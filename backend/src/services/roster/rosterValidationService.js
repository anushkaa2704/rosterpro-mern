import mongoose from 'mongoose';
import {
  Roster,
  RosterVersion,
  RosterAssignment,
  CoverageGap,
  RosterConflict,
  PodMembership
} from '../../models/index.js';
import { rosterInputService } from './rosterInputService.js';
import { operatingDateService } from './operatingDateService.js';
import { coverageAnalysisService } from './coverageAnalysisService.js';
import { rosterConflictService } from './rosterConflictService.js';
import { logAuditEvent } from '../../middleware/rbac.js';
import { notificationService } from '../notificationService.js';

export const rosterValidationService = {
  /**
   * Re-validate a roster version in-place and refresh stored conflicts & coverage gaps
   */
  validateVersion: async ({ rosterId, versionId }) => {
    const roster = await Roster.findById(rosterId).lean();
    if (!roster) throw new Error('Roster not found.');

    const version = await RosterVersion.findOne({ _id: versionId, rosterId }).lean();
    if (!version) throw new Error('Roster version not found.');

    // 1. Fetch active assignments for this version
    const assignmentDocs = await RosterAssignment.find({
      rosterVersionId: versionId,
      status: { $ne: 'CANCELLED' }
    }).lean();

    const normalizedAssignments = assignmentDocs.map((a) => ({
      id: a._id.toString(),
      user_id: a.userId.toString(),
      brand_id: a.brandId.toString(),
      process_id: a.processId.toString(),
      date: a.date
    }));

    // 2. Fetch input data
    const inputData = await rosterInputService.fetchInputData({
      month: roster.month,
      year: roster.year,
      scope: roster.scope,
      scopeId: roster.scopeId
    });

    // 3. Operating requirements
    const requirements = operatingDateService.calculateOperatingRequirements({
      brandProcesses: inputData.brandProcesses,
      period: inputData.period,
      operatingSchedules: inputData.operatingSchedules,
      calendarHolidays: inputData.calendarHolidays,
      calendarOverrides: inputData.calendarOverrides
    });

    // 4. Conflict audit
    const conflictReport = rosterConflictService.detectConflicts({
      assignments: normalizedAssignments,
      requirements,
      employees: inputData.employees,
      employeeAssignments: inputData.employeeAssignments,
      weeklyOffs: inputData.weeklyOffs,
      approvedLeaves: inputData.approvedLeaves,
      pendingLeaves: inputData.pendingLeaves,
      approvedCompOffs: inputData.approvedCompOffs,
      availabilityRestrictions: inputData.availabilityRestrictions
    });

    // 5. Coverage analysis
    const coverageReport = coverageAnalysisService.analyzeCoverage({
      requirements,
      assignments: normalizedAssignments,
      brandProcesses: inputData.brandProcesses,
      employees: inputData.employees
    });

    // 6. Persist atomically with replica-set transaction
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await CoverageGap.deleteMany({ rosterVersionId: versionId }, { session });
        await RosterConflict.deleteMany({ rosterVersionId: versionId }, { session });

        if (coverageReport.gaps.length > 0) {
          await CoverageGap.insertMany(
            coverageReport.gaps.map((g) => ({
              rosterId,
              rosterVersionId: versionId,
              date: g.date,
              brandId: g.brandId,
              processId: g.processId,
              requiredStaffing: g.requiredStaffing,
              assignedStaffing: g.assignedStaffing,
              shortage: g.shortage,
              reason: g.reason,
              recommendation: g.recommendation
            })),
            { session }
          );
        }

        if (conflictReport.conflicts.length > 0) {
          await RosterConflict.insertMany(
            conflictReport.conflicts.map((c) => ({
              rosterId,
              rosterVersionId: versionId,
              date: c.date,
              userId: c.userId || null,
              brandId: c.brandId || null,
              processId: c.processId || null,
              conflictType: c.conflictType,
              severity: c.severity,
              description: c.description
            })),
            { session }
          );
        }

        const nextStatus = conflictReport.isValidForPublish ? 'VALIDATED' : 'DRAFT';
        const summaryPayload = {
          ...coverageReport.summary,
          hardViolationCount: conflictReport.hardViolationCount,
          warningCount: conflictReport.warningCount,
          lastValidatedAt: new Date().toISOString()
        };

        await RosterVersion.updateOne(
          { _id: versionId },
          { $set: { status: nextStatus, summaryJson: summaryPayload } },
          { session }
        );

        await Roster.updateOne(
          { _id: rosterId, status: { $ne: 'PUBLISHED' } },
          { $set: { status: nextStatus } },
          { session }
        );
      });
    } finally {
      await session.endSession();
    }

    return {
      success: true,
      isValidForPublish: conflictReport.isValidForPublish,
      conflictReport,
      coverageReport,
      assignmentsCount: assignmentDocs.length
    };
  },

  /**
   * Publish a validated roster version (hard constraint check enforced)
   */
  publishVersion: async ({ rosterId, versionId, publishedBy, notes = '' }) => {
    const roster = await Roster.findById(rosterId).lean();
    if (!roster) throw new Error('Roster not found.');

    const version = await RosterVersion.findOne({ _id: versionId, rosterId }).lean();
    if (!version) throw new Error('Roster version not found.');

    const validation = await rosterValidationService.validateVersion({ rosterId, versionId });
    if (!validation.isValidForPublish) {
      const violations = validation.conflictReport.hardViolations.map((v) => v.description).join('; ');
      throw new Error(
        `Cannot publish roster: ${validation.conflictReport.hardViolationCount} critical violation(s) detected: ${violations}`
      );
    }

    const publishedAt = new Date();
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await RosterVersion.updateMany(
          { rosterId, status: 'PUBLISHED' },
          { $set: { status: 'SUPERSEDED' } },
          { session }
        );

        await RosterVersion.updateOne(
          { _id: versionId },
          { $set: { status: 'PUBLISHED' } },
          { session }
        );

        await Roster.updateOne(
          { _id: rosterId },
          { $set: { status: 'PUBLISHED', publishedBy, publishedAt } },
          { session }
        );
      });
    } finally {
      await session.endSession();
    }

    await logAuditEvent(
      publishedBy,
      'PUBLISH_ROSTER',
      'ROSTER',
      rosterId,
      `Published Monthly Roster #${rosterId} (v${version.versionNumber}) for ${roster.month}.`,
      'VALIDATED',
      'PUBLISHED',
      notes || 'Official publication by Administrator'
    );

    try {
      notificationService.createNotification({
        role: 'ALL',
        type: 'ROSTER_PUBLISHED',
        title: `Official Roster Published: ${roster.month}`,
        message: `The official work schedule for ${roster.month} (v${version.versionNumber}) is now published and active.`,
        link: '/admin?tab=roster',
        metadata: { rosterId, versionNumber: version.versionNumber }
      });
    } catch {
      // Non-blocking during phased migration
    }

    return {
      success: true,
      message: `Roster #${rosterId} (version ${version.versionNumber}) published successfully.`,
      rosterId: rosterId.toString(),
      versionId: versionId.toString(),
      versionNumber: version.versionNumber,
      publishedAt: publishedAt.toISOString()
    };
  },

  /**
   * Manual modifications (Add, Swap, or Remove an assignment)
   */
  modifyAssignment: async ({
    rosterId,
    versionId,
    assignmentId = null,
    action,
    userId,
    brandId,
    processId,
    date,
    modifiedBy,
    reason = 'Supervisor shift adjustment'
  }) => {
    const version = await RosterVersion.findOne({ _id: versionId, rosterId }).lean();
    if (!version) throw new Error('Roster version not found.');

    if (version.status === 'PUBLISHED') {
      throw new Error(
        'Cannot directly modify a PUBLISHED roster. Please trigger a regeneration to create a new draft version.'
      );
    }

    let affectedUserId = userId || null;

    try {
      if (action === 'REMOVE') {
        if (!assignmentId) throw new Error('assignmentId is required to remove an assignment.');
        const current = await RosterAssignment.findById(assignmentId).lean();
        await RosterAssignment.deleteOne({ _id: assignmentId, rosterVersionId: versionId });
        if (current?.userId && !affectedUserId) {
          affectedUserId = current.userId.toString();
        }
      } else if (action === 'ADD') {
        if (!userId || !brandId || !processId || !date) {
          throw new Error('userId, brandId, processId, and date are required to add an assignment.');
        }

        const existing = await RosterAssignment.exists({
          rosterVersionId: versionId,
          userId,
          date,
          status: { $ne: 'CANCELLED' }
        });
        if (existing) {
          const dupErr = new Error('Double booking prevented: Employee is already assigned to work on this date.');
          dupErr.statusCode = 409;
          throw dupErr;
        }

        const membership = await PodMembership.findOne({ userId }).select('podId').lean();
        await RosterAssignment.create({
          rosterId,
          rosterVersionId: versionId,
          userId,
          brandId,
          processId,
          podId: membership?.podId || null,
          date,
          shiftType: 'GENERAL',
          startTime: '09:00',
          endTime: '18:00',
          source: 'MANUAL_ADD',
          status: 'ASSIGNED'
        });
      } else if (action === 'REPLACE') {
        if (!assignmentId && userId && brandId && processId && date) {
          const existing = await RosterAssignment.exists({
            rosterVersionId: versionId,
            userId,
            date,
            status: { $ne: 'CANCELLED' }
          });
          if (existing) {
            const dupErr = new Error(
              'Double booking prevented: Selected employee is already assigned to work on this date.'
            );
            dupErr.statusCode = 409;
            throw dupErr;
          }

          const membership = await PodMembership.findOne({ userId }).select('podId').lean();
          await RosterAssignment.create({
            rosterId,
            rosterVersionId: versionId,
            userId,
            brandId,
            processId,
            podId: membership?.podId || null,
            date,
            shiftType: 'GENERAL',
            startTime: '09:00',
            endTime: '18:00',
            source: 'MANUAL_ADD',
            status: 'ASSIGNED'
          });
        } else {
          if (!userId) {
            throw new Error('A valid employee must be selected for assignment.');
          }

          const current = assignmentId ? await RosterAssignment.findById(assignmentId) : null;
          if (!current) {
            if (!brandId || !processId || !date) {
              throw new Error('assignmentId and new userId are required to replace an assigned employee.');
            }
            const membership = await PodMembership.findOne({ userId }).select('podId').lean();
            await RosterAssignment.create({
              rosterId,
              rosterVersionId: versionId,
              userId,
              brandId,
              processId,
              podId: membership?.podId || null,
              date,
              shiftType: 'GENERAL',
              startTime: '09:00',
              endTime: '18:00',
              source: 'MANUAL_ADD',
              status: 'ASSIGNED'
            });
          } else {
            const activeVersionId = versionId || current.rosterVersionId;
            const doubleCheck = await RosterAssignment.exists({
              rosterVersionId: activeVersionId,
              userId,
              date: current.date,
              _id: { $ne: assignmentId },
              status: { $ne: 'CANCELLED' }
            });
            if (doubleCheck) {
              const dupErr = new Error(
                'Double booking prevented: Target replacement employee is already assigned on this date.'
              );
              dupErr.statusCode = 409;
              throw dupErr;
            }

            const membership = await PodMembership.findOne({ userId }).select('podId').lean();
            current.userId = userId;
            current.podId = membership?.podId || null;
            current.source = 'MANUAL_SWAP';
            current.status = 'ASSIGNED';
            await current.save();
          }
        }
      }
    } catch (err) {
      if (err && err.code === 11000) {
        const dupErr = new Error(
          'Double booking prevented: Employee is already assigned to work on this date.'
        );
        dupErr.statusCode = 409;
        throw dupErr;
      }
      throw err;
    }

    const revalidation = await rosterValidationService.validateVersion({ rosterId, versionId });

    await logAuditEvent(
      modifiedBy,
      'MODIFY_ASSIGNMENT',
      'ROSTER_ASSIGNMENT',
      assignmentId,
      `Manual assignment edit (${action}) applied to Roster #${rosterId} (v${version.versionNumber}).`,
      action === 'REPLACE' ? 'REASSIGNED' : action,
      affectedUserId ? `User #${affectedUserId}` : 'UNASSIGNED',
      reason || 'Supervisor shift adjustment'
    );

    if (affectedUserId) {
      try {
        notificationService.createNotification({
          userId: affectedUserId,
          type: 'ASSIGNMENT_CHANGED',
          title: 'Shift Assignment Updated',
          message: `Your roster shift has been updated (${action}) for roster #${rosterId}.`,
          link: '/employee?tab=roster',
          metadata: { rosterId, versionId, assignmentId, action }
        });
      } catch {
        // Non-blocking during phased migration
      }
    }

    return {
      success: true,
      action,
      revalidation
    };
  }
};

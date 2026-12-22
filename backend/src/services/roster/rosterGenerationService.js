import mongoose from 'mongoose';
import {
  User,
  Roster,
  RosterVersion,
  RosterAssignment,
  CoverageGap,
  RosterConflict
} from '../../models/index.js';
import { rosterInputService } from './rosterInputService.js';
import { operatingDateService } from './operatingDateService.js';
import { employeeEligibilityService } from './employeeEligibilityService.js';
import { workloadBalancingService } from './workloadBalancingService.js';
import { coverageAnalysisService } from './coverageAnalysisService.js';
import { rosterConflictService } from './rosterConflictService.js';
import { logAuditEvent } from '../../middleware/rbac.js';
import { notificationService } from '../notificationService.js';

export const rosterGenerationService = {
  /**
   * Core Deterministic Constraint-Aware Monthly Roster Generator (MongoDB + Atlas Replica-Set Transaction)
   */
  generateMonthlyRoster: async ({
    month,
    year,
    scope = 'ORGANIZATION',
    scopeId = null,
    generatedBy = null,
    requestedByUserId = null,
    targetRosterId = null,
    changeNotes = 'Initial draft generation'
  }) => {
    const startTime = Date.now();
    const validScopeId =
      scopeId && mongoose.Types.ObjectId.isValid(String(scopeId)) ? String(scopeId) : null;

    let effectiveUserId = generatedBy || requestedByUserId;
    const userExists =
      effectiveUserId && mongoose.Types.ObjectId.isValid(String(effectiveUserId))
        ? await User.findById(effectiveUserId).select('_id').lean()
        : null;
    if (!userExists) {
      const defaultAdmin = await User.findOne({ role: 'ADMIN' }).select('_id').lean();
      if (!defaultAdmin) {
        throw new Error('No Admin user found in MongoDB. Run `npm --prefix backend run seed` first.');
      }
      effectiveUserId = defaultAdmin._id.toString();
    } else {
      effectiveUserId = userExists._id.toString();
    }

    // 1. Fetch Input Data from MongoDB
    const inputData = await rosterInputService.fetchInputData({
      month,
      year,
      scope,
      scopeId: validScopeId
    });

    // 2. Pre-validate Inputs
    const preValidation = rosterInputService.preValidateInputs(inputData);
    if (!preValidation.isValid) {
      throw new Error(`Pre-generation validation failed: ${preValidation.errors.join('; ')}`);
    }

    // 3. Calculate Daily Operating Requirements for all Brand Processes
    const requirements = operatingDateService.calculateOperatingRequirements({
      brandProcesses: inputData.brandProcesses,
      period: inputData.period,
      operatingSchedules: inputData.operatingSchedules,
      calendarHolidays: inputData.calendarHolidays,
      calendarOverrides: inputData.calendarOverrides
    });

    // 4. Create Fast In-Memory Availability Index
    const availabilityIndex = employeeEligibilityService.createAvailabilityIndex({
      weeklyOffs: inputData.weeklyOffs,
      approvedLeaves: inputData.approvedLeaves,
      pendingLeaves: inputData.pendingLeaves,
      approvedCompOffs: inputData.approvedCompOffs,
      availabilityRestrictions: inputData.availabilityRestrictions
    });

    // 5. Initialize Workload and Fairness Tracking State
    const workloadState = workloadBalancingService.initWorkloadState();

    // 6. Group Requirements by Date for Coordinated Daily Allocation
    const requirementsByDate = new Map();
    requirements.forEach((req) => {
      const list = requirementsByDate.get(req.date) || [];
      list.push(req);
      requirementsByDate.set(req.date, list);
    });

    const sortedDates = Array.from(requirementsByDate.keys()).sort();
    const generatedAssignments = [];

    // 7. Deterministic Allocation Loop across Operating Dates (pure in-memory)
    sortedDates.forEach((date) => {
      const dayReqs = requirementsByDate.get(date) || [];
      const assignedEmployeesOnDate = new Set();

      dayReqs.sort((a, b) => b.requiredStaffing - a.requiredStaffing);

      dayReqs.forEach((req) => {
        if (!req.isOpen || req.requiredStaffing <= 0) {
          return;
        }

        const eligibleCandidates = [];
        inputData.employees.forEach((emp) => {
          const check = employeeEligibilityService.checkEligibility({
            employee: emp,
            date: req.date,
            dayOfWeek: req.dayOfWeek,
            brandId: req.brandId,
            processId: req.processId,
            employeeAssignments: inputData.employeeAssignments,
            availabilityIndex,
            assignedEmployeesOnDate
          });

          if (check.isEligible) {
            eligibleCandidates.push({
              employee: emp,
              assignmentDetails: check.assignmentDetails,
              hasPendingLeave: check.hasPendingLeave
            });
          }
        });

        const rankedCandidates = workloadBalancingService.rankCandidates({
          candidates: eligibleCandidates,
          date: req.date,
          dayOfWeek: req.dayOfWeek,
          brandId: req.brandId,
          processId: req.processId,
          workloadState
        });

        const countToAssign = Math.min(req.requiredStaffing, rankedCandidates.length);

        for (let i = 0; i < countToAssign; i++) {
          const emp = rankedCandidates[i].employee;

          generatedAssignments.push({
            userId: emp.id,
            employeeName: emp.name,
            employeeId: emp.employee_id,
            podId: emp.pod_id,
            podName: emp.pod_name,
            brandId: req.brandId,
            brandName: req.brandName,
            processId: req.processId,
            processName: req.processName,
            date: req.date,
            shiftType: 'GENERAL',
            startTime: req.openTime || '09:00',
            endTime: req.closeTime || '18:00',
            source: 'AUTO',
            status: 'ASSIGNED'
          });

          assignedEmployeesOnDate.add(emp.id);

          workloadBalancingService.recordAssignment(
            workloadState,
            emp.id,
            req.date,
            req.dayOfWeek,
            req.brandId
          );
        }
      });
    });

    // 8. Analyze Coverage Gaps and Metrics
    const coverageReport = coverageAnalysisService.analyzeCoverage({
      requirements,
      assignments: generatedAssignments.map((a) => ({
        user_id: a.userId,
        brand_id: a.brandId,
        process_id: a.processId,
        date: a.date
      })),
      brandProcesses: inputData.brandProcesses,
      employees: inputData.employees
    });

    // 9. Run Conflict Validation Engine
    const conflictReport = rosterConflictService.detectConflicts({
      assignments: generatedAssignments.map((a) => ({
        user_id: a.userId,
        brand_id: a.brandId,
        process_id: a.processId,
        date: a.date
      })),
      requirements,
      employees: inputData.employees,
      employeeAssignments: inputData.employeeAssignments,
      weeklyOffs: inputData.weeklyOffs,
      approvedLeaves: inputData.approvedLeaves,
      pendingLeaves: inputData.pendingLeaves,
      approvedCompOffs: inputData.approvedCompOffs,
      availabilityRestrictions: inputData.availabilityRestrictions
    });

    const executionTimeMs = Date.now() - startTime;

    // 10. Persist Atomically Using Mongoose Replica-Set Transaction
    const session = await mongoose.startSession();
    let persisted;
    try {
      await session.withTransaction(async () => {
        let rosterDoc;
        let versionNumber = 1;

        if (!targetRosterId) {
          const existingRoster = await Roster.findOne({
            month,
            scope,
            scopeId: validScopeId
          }).session(session);

          if (existingRoster) {
            versionNumber = existingRoster.currentVersion + 1;
            existingRoster.currentVersion = versionNumber;
            existingRoster.status = 'DRAFT';
            await existingRoster.save({ session });
            rosterDoc = existingRoster;
          } else {
            const scopeCode = scope === 'ORGANIZATION' ? 'ALL' : `${scope}-${validScopeId || 0}`;
            const rosterCode = `RST-${month}-${scopeCode}-V1`;
            const [createdRoster] = await Roster.create(
              [
                {
                  code: rosterCode,
                  month,
                  year: inputData.period.year,
                  scope,
                  scopeId: validScopeId,
                  status: 'DRAFT',
                  currentVersion: 1,
                  generatedBy: effectiveUserId
                }
              ],
              { session }
            );
            rosterDoc = createdRoster;
            versionNumber = 1;
          }
        } else {
          const existing = await Roster.findById(targetRosterId).session(session);
          if (!existing) {
            throw new Error('Target roster not found.');
          }
          versionNumber = (existing.currentVersion || 1) + 1;
          existing.currentVersion = versionNumber;
          existing.status = 'DRAFT';
          await existing.save({ session });
          rosterDoc = existing;
        }

        const summaryPayload = {
          ...coverageReport.summary,
          hardViolationCount: conflictReport.hardViolationCount,
          warningCount: conflictReport.warningCount,
          executionTimeMs,
          generatedAt: new Date().toISOString()
        };

        const [versionDoc] = await RosterVersion.create(
          [
            {
              rosterId: rosterDoc._id,
              versionNumber,
              status: 'DRAFT',
              summaryJson: summaryPayload,
              changeSummary: changeNotes,
              createdBy: effectiveUserId
            }
          ],
          { session }
        );

        if (generatedAssignments.length > 0) {
          const assignmentDocs = generatedAssignments.map((a) => ({
            rosterId: rosterDoc._id,
            rosterVersionId: versionDoc._id,
            userId: a.userId,
            brandId: a.brandId,
            processId: a.processId,
            podId: a.podId || null,
            date: a.date,
            shiftType: a.shiftType,
            startTime: a.startTime,
            endTime: a.endTime,
            source: a.source,
            status: a.status
          }));
          await RosterAssignment.insertMany(assignmentDocs, { session });
        }

        if (coverageReport.gaps.length > 0) {
          const gapDocs = coverageReport.gaps.map((g) => ({
            rosterId: rosterDoc._id,
            rosterVersionId: versionDoc._id,
            date: g.date,
            brandId: g.brandId,
            processId: g.processId,
            requiredStaffing: g.requiredStaffing,
            assignedStaffing: g.assignedStaffing,
            shortage: g.shortage,
            reason: g.reason,
            recommendation: g.recommendation
          }));
          await CoverageGap.insertMany(gapDocs, { session });
        }

        if (conflictReport.conflicts.length > 0) {
          const conflictDocs = conflictReport.conflicts.map((c) => ({
            rosterId: rosterDoc._id,
            rosterVersionId: versionDoc._id,
            date: c.date,
            userId: c.userId || null,
            brandId: c.brandId || null,
            processId: c.processId || null,
            conflictType: c.conflictType,
            severity: c.severity,
            description: c.description
          }));
          await RosterConflict.insertMany(conflictDocs, { session });
        }

        persisted = {
          rosterId: rosterDoc._id.toString(),
          versionId: versionDoc._id.toString(),
          versionNumber
        };
      });
    } catch (err) {
      if (err && err.code === 11000) {
        const dupErr = new Error(
          'Duplicate key conflict prevented double-booking (employee already assigned on this date in this roster version).'
        );
        dupErr.statusCode = 409;
        throw dupErr;
      }
      throw err;
    } finally {
      await session.endSession();
    }

    await logAuditEvent(
      effectiveUserId,
      'GENERATE_ROSTER',
      'ROSTER',
      persisted.rosterId,
      `Generated Monthly Roster draft #${persisted.rosterId} (v${persisted.versionNumber}) for ${month} [${scope}]. ${generatedAssignments.length} assignments created.`,
      null,
      `v${persisted.versionNumber}`,
      changeNotes || 'Automated monthly generation run'
    );

    try {
      notificationService.createNotification({
        role: 'ADMIN',
        type: 'ROSTER_VERSION_GENERATED',
        title: 'New Roster Version Generated',
        message: `Roster #${persisted.rosterId} (v${persisted.versionNumber}) for ${month} created with ${generatedAssignments.length} shifts.`,
        link: '/admin?tab=roster',
        metadata: { rosterId: persisted.rosterId, versionNumber: persisted.versionNumber }
      });
    } catch {
      // Non-blocking during phased migration while notifications remain on legacy SQLite
    }

    return {
      success: true,
      rosterId: persisted.rosterId,
      versionId: persisted.versionId,
      versionNumber: persisted.versionNumber,
      month,
      scope,
      scopeId: validScopeId,
      status: 'DRAFT',
      executionTimeMs,
      summary: {
        ...coverageReport.summary,
        hardViolationCount: conflictReport.hardViolationCount,
        warningCount: conflictReport.warningCount,
        isValidForPublish: conflictReport.isValidForPublish
      },
      coverageReport,
      conflictReport,
      assignments: generatedAssignments,
      workloadDistribution: coverageReport.workloadDistribution
    };
  }
};

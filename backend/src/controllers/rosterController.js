import mongoose from 'mongoose';
import {
  Roster,
  RosterVersion,
  RosterAssignment,
  CoverageGap,
  RosterConflict,
  PodMembership
} from '../models/index.js';
import { rosterInputService } from '../services/roster/rosterInputService.js';
import { rosterGenerationService } from '../services/roster/rosterGenerationService.js';
import { rosterValidationService } from '../services/roster/rosterValidationService.js';
import { logAuditEvent } from '../middleware/rbac.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

async function buildRosterAssignmentScope(user) {
  if (user.role === 'EMPLOYEE') return { userId: user.id };
  if (user.role !== 'POD_LEAD' || !isValidId(user.podId)) return null;

  const memberIds = await PodMembership.distinct('userId', { podId: user.podId });
  return {
    $or: [
      { podId: user.podId },
      { userId: { $in: [...new Set([user.id, ...memberIds.map(String)])] } }
    ]
  };
}

async function canAccessRoster(user, roster) {
  if (user.role === 'ADMIN') return true;
  if (isOwnPodRoster(user, roster)) return true;

  const assignmentScope = await buildRosterAssignmentScope(user);
  if (!assignmentScope) return false;
  return Boolean(await RosterAssignment.exists({
    rosterId: roster._id,
    status: { $ne: 'CANCELLED' },
    ...assignmentScope
  }));
}

function isOwnPodRoster(user, roster) {
  return Boolean(
    user.podId &&
    roster.scope === 'POD' &&
    String(roster.scopeId) === String(user.podId)
  );
}

function serializeRoster(r, totalAssignments = 0, summary = null) {
  return {
    id: r._id.toString(),
    code: r.code,
    month: r.month,
    year: r.year,
    scope: r.scope,
    scope_id: r.scopeId || null,
    status: r.status,
    current_version: r.currentVersion,
    generated_by: r.generatedBy?._id?.toString() || r.generatedBy?.toString() || null,
    generated_by_name: r.generatedBy?.name || null,
    published_by: r.publishedBy?._id?.toString() || r.publishedBy?.toString() || null,
    published_by_name: r.publishedBy?.name || null,
    published_at: r.publishedAt || null,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
    total_assignments: totalAssignments,
    summary
  };
}

function serializeVersion(v, includeSummary = true) {
  return {
    id: v._id.toString(),
    roster_id: v.rosterId.toString(),
    version_number: v.versionNumber,
    status: v.status,
    summary_json: includeSummary && v.summaryJson ? JSON.stringify(v.summaryJson) : null,
    summary: includeSummary ? v.summaryJson || null : null,
    change_summary: v.changeSummary || '',
    created_by: v.createdBy?._id?.toString() || v.createdBy?.toString() || null,
    created_by_name: v.createdBy?.name || null,
    created_at: v.createdAt
  };
}

async function resolveTargetVersionId(rosterId, explicitVersionId = null, assignmentId = null) {
  if (explicitVersionId && isValidId(explicitVersionId)) {
    const version = await RosterVersion.findOne({ _id: explicitVersionId, rosterId }).select('_id').lean();
    return version?._id?.toString() || null;
  }
  if (assignmentId && isValidId(assignmentId)) {
    const asgn = await RosterAssignment.findOne({ _id: assignmentId, rosterId })
      .select('rosterVersionId')
      .lean();
    if (asgn?.rosterVersionId) return asgn.rosterVersionId.toString();
  }
  const latest = await RosterVersion.findOne({ rosterId })
    .sort({ versionNumber: -1 })
    .select('_id')
    .lean();
  return latest ? latest._id.toString() : null;
}

function escapeCsv(str) {
  if (str === null || str === undefined) return '""';
  return `"${String(str).replace(/"/g, '""')}"`;
}

export const rosterController = {
  authorizeRosterScope: async (req, res, next) => {
    try {
      if (!isValidId(req.params.id)) return next();
      const roster = await Roster.findById(req.params.id).select('_id scope scopeId').lean();
      if (!roster || await canAccessRoster(req.user, roster)) return next();
      return res.status(403).json({
        success: false,
        message: 'Forbidden. This roster is outside your assigned scope.'
      });
    } catch (error) {
      console.error('[rosterController.authorizeRosterScope Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to authorize roster access.' });
    }
  },

  authorizePodCoverageScope: async (req, res, next) => {
    try {
      if (req.user.role === 'ADMIN' || !isValidId(req.params.id)) return next();
      const roster = await Roster.findById(req.params.id).select('_id scope scopeId').lean();
      if (!roster || isOwnPodRoster(req.user, roster)) return next();
      return res.status(403).json({
        success: false,
        message: 'Forbidden. Coverage reports are limited to your assigned pod.'
      });
    } catch (error) {
      console.error('[rosterController.authorizePodCoverageScope Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to authorize coverage access.' });
    }
  },

  /**
   * Pre-generation Input Validation
   */
  preValidate: async (req, res) => {
    try {
      const {
        month = new Date().toISOString().slice(0, 7),
        year = new Date().getFullYear(),
        scope = 'ORGANIZATION',
        scopeId = null
      } = req.body;

      const inputData = await rosterInputService.fetchInputData({
        month,
        year: parseInt(year, 10),
        scope,
        scopeId: scopeId && isValidId(scopeId) ? String(scopeId) : null
      });

      const validation = rosterInputService.preValidateInputs(inputData);

      return res.json({
        success: true,
        month,
        scope,
        validation
      });
    } catch (error) {
      console.error('[rosterController.preValidate Error]', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Generate Roster Draft
   */
  generateRoster: async (req, res) => {
    try {
      const {
        month,
        year,
        scope = 'ORGANIZATION',
        scopeId = null,
        changeNotes = 'Generated via Roster Engine'
      } = req.body;

      if (!month) {
        return res.status(400).json({ success: false, message: 'Month (YYYY-MM) is required.' });
      }

      const result = await rosterGenerationService.generateMonthlyRoster({
        month,
        year: year ? parseInt(year, 10) : parseInt(month.split('-')[0], 10),
        scope,
        scopeId: scopeId && isValidId(scopeId) ? String(scopeId) : null,
        generatedBy: req.user.id,
        changeNotes
      });

      return res.status(201).json({
        success: true,
        message: `Roster draft generated successfully for ${month}.`,
        ...result
      });
    } catch (error) {
      console.error('[rosterController.generateRoster Error]', error);
      const status = error.statusCode || (error.code === 11000 ? 409 : 400);
      return res.status(status).json({ success: false, message: error.message });
    }
  },

  /**
   * Get list of rosters
   */
  getRosters: async (req, res) => {
    try {
      const { month, scope, status } = req.query;
      const filter = {};
      if (month) filter.month = month;
      if (scope) filter.scope = scope;
      if (status) filter.status = status;

      let rosterDocs = await Roster.find(filter)
        .populate('generatedBy', 'name')
        .populate('publishedBy', 'name')
        .sort({ createdAt: -1 })
        .lean();

      let assignmentScope = null;
      if (req.user.role !== 'ADMIN') {
        assignmentScope = await buildRosterAssignmentScope(req.user);
        const rosterIdsToCheck = rosterDocs.map((r) => r._id);
        const assignedRosterIds = assignmentScope && rosterIdsToCheck.length
          ? await RosterAssignment.distinct('rosterId', {
              rosterId: { $in: rosterIdsToCheck },
              status: { $ne: 'CANCELLED' },
              ...assignmentScope
            })
          : [];
        const assignedRosterSet = new Set(assignedRosterIds.map(String));
        rosterDocs = rosterDocs.filter((roster) => (
          (req.user.podId &&
            roster.scope === 'POD' &&
            String(roster.scopeId) === String(req.user.podId)) ||
          assignedRosterSet.has(roster._id.toString())
        ));
      }

      const rosterIds = rosterDocs.map((r) => r._id);

      const [assignmentCounts, versions] = await Promise.all([
        rosterIds.length
          ? RosterAssignment.aggregate([
              {
                $match: {
                  rosterId: { $in: rosterIds },
                  status: { $ne: 'CANCELLED' },
                  ...(assignmentScope || {})
                }
              },
              { $group: { _id: '$rosterId', count: { $sum: 1 } } }
            ])
          : [],
        rosterIds.length
          ? RosterVersion.find({ rosterId: { $in: rosterIds } })
              .select('rosterId versionNumber summaryJson')
              .lean()
          : []
      ]);

      const countMap = new Map(assignmentCounts.map((c) => [c._id.toString(), c.count]));
      const summaryMap = new Map(
        versions.map((v) => [`${v.rosterId.toString()}_${v.versionNumber}`, v.summaryJson || null])
      );

      const rosters = rosterDocs.map((r) => {
        const key = r._id.toString();
        return serializeRoster(
          r,
          countMap.get(key) || 0,
          req.user.role === 'ADMIN'
            ? summaryMap.get(`${key}_${r.currentVersion}`) || null
            : null
        );
      });

      return res.json({ success: true, count: rosters.length, rosters });
    } catch (error) {
      console.error('[rosterController.getRosters Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch rosters.' });
    }
  },

  /**
   * Get single roster detail by ID
   */
  getRosterById: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const rosterDoc = await Roster.findById(id)
        .populate('generatedBy', 'name')
        .populate('publishedBy', 'name')
        .lean();

      if (!rosterDoc) {
        return res.status(404).json({ success: false, message: 'Roster not found.' });
      }
      if (!(await canAccessRoster(req.user, rosterDoc))) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. This roster is outside your assigned scope.'
        });
      }

      const versionDocs = await RosterVersion.find({ rosterId: id })
        .populate('createdBy', 'name')
        .sort({ versionNumber: -1 })
        .lean();

      const includeSummary = req.user.role === 'ADMIN';
      const versions = versionDocs.map((version) => serializeVersion(version, includeSummary));
      const currentVersion =
        versions.find((v) => v.version_number === rosterDoc.currentVersion) || versions[0] || null;
      const assignmentScope = await buildRosterAssignmentScope(req.user);
      const totalAssignments = await RosterAssignment.countDocuments({
        rosterId: id,
        status: { $ne: 'CANCELLED' },
        ...(assignmentScope || {})
      });

      return res.json({
        success: true,
        roster: serializeRoster(rosterDoc, totalAssignments, currentVersion?.summary || null),
        currentVersion,
        versions
      });
    } catch (error) {
      console.error('[rosterController.getRosterById Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch roster details.' });
    }
  },

  /**
   * Get assignments for a roster
   */
  getRosterAssignments: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const { versionId, date, brandId, processId, podId, userId } = req.query;

      const roster = await Roster.findById(id).select('_id scope scopeId').lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });
      if (!(await canAccessRoster(req.user, roster))) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. This roster is outside your assigned scope.'
        });
      }

      if (userId && userId !== 'ALL' && !isValidId(userId)) {
        return res.status(400).json({ success: false, message: 'Invalid user ID.' });
      }
      if (podId && podId !== 'ALL' && !isValidId(podId)) {
        return res.status(400).json({ success: false, message: 'Invalid pod ID.' });
      }
      if (req.user.role !== 'ADMIN' && podId && (podId === 'ALL' || String(podId) !== String(req.user.podId))) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only access your assigned pod.' });
      }
      if (req.user.role === 'EMPLOYEE' && userId && userId !== 'ALL' && String(userId) !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only access your own assignments.' });
      }
      if (req.user.role === 'POD_LEAD' && userId && userId !== 'ALL' && String(userId) !== String(req.user.id)) {
        const membership = await PodMembership.exists({ userId, podId: req.user.podId });
        if (!membership) {
          return res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your assigned pod.' });
        }
      }

      const targetVersionId = await resolveTargetVersionId(id, versionId);
      const filter = { rosterId: id, status: { $ne: 'CANCELLED' } };
      if (targetVersionId) filter.rosterVersionId = targetVersionId;

      // RBAC Scoping
      if (req.user.role === 'EMPLOYEE') {
        filter.userId = req.user.id;
      } else if (req.user.role === 'POD_LEAD') {
        const orConds = [{ userId: req.user.id }];
        if (req.user.podId && isValidId(req.user.podId)) {
          orConds.push({ podId: req.user.podId });
        }
        filter.$or = orConds;
      }

      if (userId && userId !== 'ALL') filter.userId = userId;
      if (date) filter.date = date;
      if (brandId && isValidId(brandId)) filter.brandId = brandId;
      if (processId && isValidId(processId)) filter.processId = processId;
      if (podId && isValidId(podId)) filter.podId = podId;
      if (req.user.role === 'EMPLOYEE') filter.userId = req.user.id;

      const docs = await RosterAssignment.find(filter)
        .populate('userId', 'name employeeId email')
        .populate('podId', 'name')
        .populate('brandId', 'name code')
        .populate('processId', 'name code')
        .lean();

      const missingPodUserIds = docs
        .filter((d) => !d.podId && d.userId)
        .map((d) => d.userId._id);
      const fallbackMemberships = missingPodUserIds.length
        ? await PodMembership.find({ userId: { $in: missingPodUserIds } })
            .populate('podId', 'name')
            .lean()
        : [];
      const fallbackPodMap = new Map(
        fallbackMemberships.map((m) => [m.userId.toString(), m.podId])
      );

      const assignments = docs
        .map((ra) => {
          const uid = ra.userId?._id?.toString() || null;
          const resolvedPod = ra.podId || (uid ? fallbackPodMap.get(uid) : null);
          return {
            id: ra._id.toString(),
            roster_id: ra.rosterId.toString(),
            roster_version_id: ra.rosterVersionId.toString(),
            user_id: uid,
            employee_name: ra.userId?.name || null,
            user_name: ra.userId?.name || null,
            employee_id: ra.userId?.employeeId || null,
            employee_email: ra.userId?.email || null,
            pod_id: resolvedPod?._id?.toString() || null,
            pod_name: resolvedPod?.name || 'Unassigned',
            brand_id: ra.brandId?._id?.toString() || null,
            brand_name: ra.brandId?.name || null,
            brand_code: ra.brandId?.code || null,
            process_id: ra.processId?._id?.toString() || null,
            process_name: ra.processId?.name || null,
            process_code: ra.processId?.code || null,
            date: ra.date,
            shift_type: ra.shiftType,
            start_time: ra.startTime,
            end_time: ra.endTime,
            source: ra.source,
            status: ra.status
          };
        })
        .sort((a, b) => {
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          const brandCmp = (a.brand_name || '').localeCompare(b.brand_name || '');
          return brandCmp !== 0 ? brandCmp : (a.employee_name || '').localeCompare(b.employee_name || '');
        });

      return res.json({
        success: true,
        count: assignments.length,
        assignments
      });
    } catch (error) {
      console.error('[rosterController.getRosterAssignments Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch assignments.' });
    }
  },

  /**
   * Get coverage gaps for a roster
   */
  getRosterCoverage: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const roster = await Roster.findById(id).lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });
      if (req.user.role !== 'ADMIN' && !isOwnPodRoster(req.user, roster)) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. Coverage reports are limited to your assigned pod.'
        });
      }

      let targetVersionId = await resolveTargetVersionId(id, req.query.versionId);
      if (req.query.versionId && !targetVersionId) {
        return res.status(404).json({ success: false, message: 'Roster version not found.' });
      }
      if (!targetVersionId) {
        const curVer = await RosterVersion.findOne({
          rosterId: id,
          versionNumber: roster.currentVersion
        })
          .select('_id')
          .lean();
        targetVersionId = curVer?._id?.toString() || null;
      }

      const [gapDocs, versionDoc] = await Promise.all([
        targetVersionId
          ? CoverageGap.find({ rosterVersionId: targetVersionId })
              .populate('brandId', 'name')
              .populate('processId', 'name')
              .lean()
          : [],
        targetVersionId
          ? RosterVersion.findById(targetVersionId).select('summaryJson').lean()
          : null
      ]);

      const gaps = gapDocs
        .map((g) => ({
          id: g._id.toString(),
          roster_id: g.rosterId.toString(),
          roster_version_id: g.rosterVersionId.toString(),
          date: g.date,
          brand_id: g.brandId?._id?.toString() || null,
          brand_name: g.brandId?.name || null,
          process_id: g.processId?._id?.toString() || null,
          process_name: g.processId?.name || null,
          required_staffing: g.requiredStaffing,
          assigned_staffing: g.assignedStaffing,
          shortage: g.shortage,
          reason: g.reason,
          recommendation: g.recommendation,
          created_at: g.createdAt
        }))
        .sort((a, b) => {
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          return (a.brand_name || '').localeCompare(b.brand_name || '');
        });

      return res.json({
        success: true,
        summary: versionDoc?.summaryJson || null,
        gapsCount: gaps.length,
        gaps
      });
    } catch (error) {
      console.error('[rosterController.getRosterCoverage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch coverage details.' });
    }
  },

  /**
   * Get conflicts for a roster (Conflict Center data)
   */
  getRosterConflicts: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const { category, severity, status } = req.query;
      const roster = await Roster.findById(id).lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = await resolveTargetVersionId(id, req.query.versionId);
      if (req.query.versionId && !targetVersionId) {
        return res.status(404).json({ success: false, message: 'Roster version not found.' });
      }
      if (!targetVersionId) {
        const curVer = await RosterVersion.findOne({
          rosterId: id,
          versionNumber: roster.currentVersion
        })
          .select('_id')
          .lean();
        targetVersionId = curVer?._id?.toString() || null;
      }

      const filter = targetVersionId ? { rosterVersionId: targetVersionId } : { rosterId: id };

      if (req.user.role === 'POD_LEAD' && req.user.podId && isValidId(req.user.podId)) {
        const podUserIds = await PodMembership.distinct('userId', { podId: req.user.podId });
        filter.userId = { $in: podUserIds };
      } else if (req.user.role === 'EMPLOYEE') {
        filter.userId = req.user.id;
      }

      if (severity && severity !== 'ALL') {
        filter.severity = severity;
      }
      if (status && status !== 'ALL') {
        filter.status = status;
      }

      const rawDocs = await RosterConflict.find(filter)
        .populate('userId', 'name employeeId')
        .populate('brandId', 'name code')
        .populate('processId', 'name code')
        .lean();

      const conflictUserIds = rawDocs.filter((c) => c.userId).map((c) => c.userId._id);
      const memberships = conflictUserIds.length
        ? await PodMembership.find({ userId: { $in: conflictUserIds } })
            .populate('podId', 'name')
            .lean()
        : [];
      const membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));

      const conflicts = rawDocs
        .map((c) => {
          const ct = c.conflictType;
          let cat = 'CRITICAL';
          if (['LEAVE_OVERLAP', 'COMPOFF_OVERLAP', 'WEEKLY_OFF_OVERLAP', 'PENDING_LEAVE_RISK'].includes(ct)) {
            cat = 'AVAILABILITY';
          } else if (['INVALID_ASSIGNMENT', 'DOUBLE_BOOKING', 'INACTIVE_USER'].includes(ct)) {
            cat = 'ASSIGNMENT';
          } else if (ct === 'CLOSED_DAY_ASSIGNMENT') {
            cat = 'CALENDAR';
          } else if (ct === 'UNDERSTAFFED') {
            cat = 'STAFFING';
          }

          let suggestion = c.suggestedResolution;
          if (!suggestion) {
            switch (ct) {
              case 'LEAVE_OVERLAP':
                suggestion = 'Replace employee with an eligible active specialist or remove assignment.';
                break;
              case 'WEEKLY_OFF_OVERLAP':
                suggestion = 'Reassign shift to another active specialist not scheduled on their weekly off.';
                break;
              case 'DOUBLE_BOOKING':
                suggestion = 'Remove duplicate shift assignment so specialist only works one shift per date.';
                break;
              case 'CLOSED_DAY_ASSIGNMENT':
                suggestion = 'Remove assignment as operating schedule specifies closed status.';
                break;
              case 'INVALID_ASSIGNMENT':
                suggestion = 'Verify active brand-process certification or assign qualified specialist.';
                break;
              case 'UNDERSTAFFED':
                suggestion = 'Assign an additional eligible specialist from available pod capacity to satisfy minimum staffing.';
                break;
              case 'PENDING_LEAVE_RISK':
                suggestion = 'Review and resolve pending leave application to secure scheduling certainty.';
                break;
              case 'EXCESSIVE_CONSECUTIVE_DAYS':
                suggestion = 'Rebalance shift to provide an off-day and prevent consecutive day fatigue.';
                break;
              default:
                suggestion = 'Review assignment and verify constraint compliance.';
            }
          }

          const uid = c.userId?._id?.toString() || null;
          const m = uid ? membershipMap.get(uid) : null;

          return {
            id: c._id.toString(),
            roster_id: c.rosterId.toString(),
            roster_version_id: c.rosterVersionId.toString(),
            date: c.date,
            user_id: uid,
            employee_name: c.userId?.name || null,
            employee_id: c.userId?.employeeId || null,
            pod_id: m?.podId?._id?.toString() || null,
            pod_name: m?.podId?.name || null,
            brand_id: c.brandId?._id?.toString() || null,
            brand_name: c.brandId?.name || null,
            brand_code: c.brandId?.code || null,
            process_id: c.processId?._id?.toString() || null,
            process_name: c.processId?.name || null,
            process_code: c.processId?.code || null,
            conflict_type: ct,
            severity: c.severity,
            description: c.description,
            category: cat,
            suggested_resolution: suggestion,
            status: c.status || 'OPEN',
            resolved_at: c.resolvedAt || null,
            resolved_by: c.resolvedBy?.toString() || null,
            resolution_notes: c.resolutionNotes || null,
            created_at: c.createdAt
          };
        })
        .sort((a, b) => {
          const sevCmp = (b.severity || '').localeCompare(a.severity || '');
          return sevCmp !== 0 ? sevCmp : a.date.localeCompare(b.date);
        });

      const filtered =
        category && category !== 'ALL'
          ? conflicts.filter(
              (c) => c.category === category || (category === 'CRITICAL' && c.severity === 'CRITICAL')
            )
          : conflicts;

      return res.json({
        success: true,
        totalConflicts: conflicts.length,
        hardViolations: conflicts.filter((c) => c.severity === 'CRITICAL'),
        warnings: conflicts.filter((c) => c.severity === 'WARNING'),
        suggestions: conflicts.filter((c) => c.severity === 'SUGGESTION'),
        criticalCount: conflicts.filter((c) => c.severity === 'CRITICAL').length,
        staffingCount: conflicts.filter((c) => c.category === 'STAFFING').length,
        availabilityCount: conflicts.filter((c) => c.category === 'AVAILABILITY').length,
        assignmentCount: conflicts.filter((c) => c.category === 'ASSIGNMENT').length,
        calendarCount: conflicts.filter((c) => c.category === 'CALENDAR').length,
        conflicts: filtered
      });
    } catch (error) {
      console.error('[rosterController.getRosterConflicts Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch conflicts.' });
    }
  },

  /**
   * Resolve a Conflict
   */
  resolveConflict: async (req, res) => {
    try {
      const { conflictId } = req.params;
      if (!isValidId(conflictId)) {
        return res.status(400).json({ success: false, message: 'Invalid conflict ID.' });
      }
      const { notes = 'Resolved by administrator' } = req.body;

      const conflict = await RosterConflict.findById(conflictId);
      if (!conflict) return res.status(404).json({ success: false, message: 'Conflict record not found.' });

      conflict.status = 'RESOLVED';
      conflict.resolutionNotes = notes;
      conflict.resolvedBy = req.user.id;
      conflict.resolvedAt = new Date();
      await conflict.save();

      await logAuditEvent(
        req.user.id,
        'RESOLVE_CONFLICT',
        'ROSTER_CONFLICT',
        conflictId,
        `Resolved conflict #${conflictId} (${conflict.conflictType}) on ${conflict.date}: ${notes}`,
        'OPEN',
        'RESOLVED',
        notes
      );

      return res.json({ success: true, message: 'Conflict marked as resolved.' });
    } catch (error) {
      console.error('[rosterController.resolveConflict Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to resolve conflict.' });
    }
  },

  /**
   * Dismiss a Warning Conflict
   */
  dismissConflict: async (req, res) => {
    try {
      const { conflictId } = req.params;
      if (!isValidId(conflictId)) {
        return res.status(400).json({ success: false, message: 'Invalid conflict ID.' });
      }
      const { notes = 'Acknowledged and dismissed' } = req.body;

      const conflict = await RosterConflict.findById(conflictId);
      if (!conflict) return res.status(404).json({ success: false, message: 'Conflict record not found.' });

      if (conflict.severity === 'CRITICAL') {
        return res.status(400).json({
          success: false,
          message:
            'Critical hard violations cannot be dismissed. They must be resolved through schedule modification or employee swap.'
        });
      }

      conflict.status = 'DISMISSED';
      conflict.resolutionNotes = notes;
      conflict.resolvedBy = req.user.id;
      conflict.resolvedAt = new Date();
      await conflict.save();

      await logAuditEvent(
        req.user.id,
        'DISMISS_CONFLICT',
        'ROSTER_CONFLICT',
        conflictId,
        `Dismissed warning conflict #${conflictId}: ${notes}`,
        'OPEN',
        'DISMISSED',
        notes
      );

      return res.json({ success: true, message: 'Warning conflict dismissed.' });
    } catch (error) {
      console.error('[rosterController.dismissConflict Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to dismiss conflict.' });
    }
  },

  /**
   * Export Roster Assignments as CSV Matrix with Dates on Columns
   */
  exportAssignments: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const { versionId, podId, brandId, processId, userId, employeeId } = req.query;
      const roster = await Roster.findById(id).lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });
      if (!(await canAccessRoster(req.user, roster))) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. This roster is outside your assigned scope.'
        });
      }

      const targetUserId = userId || employeeId;
      if (podId && podId !== 'ALL' && !isValidId(podId)) {
        return res.status(400).json({ success: false, message: 'Invalid pod ID.' });
      }
      if (req.user.role !== 'ADMIN' && podId && podId !== 'ALL' && String(podId) !== String(req.user.podId)) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only access your assigned pod.' });
      }
      if (targetUserId && targetUserId !== 'ALL' && !isValidId(targetUserId)) {
        return res.status(400).json({ success: false, message: 'Invalid user ID.' });
      }
      if (req.user.role === 'EMPLOYEE' && targetUserId && targetUserId !== 'ALL' && String(targetUserId) !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only export your own assignments.' });
      }
      if (req.user.role === 'POD_LEAD' && targetUserId && targetUserId !== 'ALL' && String(targetUserId) !== String(req.user.id)) {
        const membership = await PodMembership.exists({ userId: targetUserId, podId: req.user.podId });
        if (!membership) {
          return res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your assigned pod.' });
        }
      }

      const targetVersionId = await resolveTargetVersionId(id, versionId);
      if (!targetVersionId) {
        return res.status(404).json({ success: false, message: 'No roster version found to export.' });
      }

      const filter = { rosterVersionId: targetVersionId, status: { $ne: 'CANCELLED' } };
      if (req.user.role === 'EMPLOYEE') {
        filter.userId = req.user.id;
      } else if (req.user.role === 'POD_LEAD' && req.user.podId && isValidId(req.user.podId)) {
        const memberIds = await PodMembership.distinct('userId', { podId: req.user.podId });
        filter.$or = [
          { podId: req.user.podId },
          { userId: { $in: [...new Set([req.user.id, ...memberIds.map(String)])] } }
        ];
      } else if (podId && podId !== 'ALL' && isValidId(podId)) {
        filter.podId = podId;
      }
      if (brandId && brandId !== 'ALL' && isValidId(brandId)) filter.brandId = brandId;
      if (processId && processId !== 'ALL' && isValidId(processId)) filter.processId = processId;
      if (targetUserId && targetUserId !== 'ALL' && isValidId(targetUserId)) {
        filter.userId = targetUserId;
      }
      if (req.user.role === 'EMPLOYEE') filter.userId = req.user.id;

      const rows = await RosterAssignment.find(filter)
        .populate('userId', 'name employeeId')
        .populate('podId', 'name')
        .populate('brandId', 'name code')
        .populate('processId', 'name code')
        .lean();

      const [yearStr, monthStr] = roster.month.split('-');
      const year = parseInt(yearStr, 10);
      const monthIndex = parseInt(monthStr, 10) - 1;
      const daysCount = new Date(year, monthIndex + 1, 0).getDate();

      const dayKeys = [];
      const dayHeaders = [];
      const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      for (let d = 1; d <= daysCount; d++) {
        const dateKey = `${roster.month}-${String(d).padStart(2, '0')}`;
        dayKeys.push(dateKey);
        dayHeaders.push(`${dateKey} (${weekdays[new Date(year, monthIndex, d).getDay()]})`);
      }

      const employeeMap = new Map();
      rows.forEach((r) => {
        const uid = r.userId?._id?.toString();
        if (!uid) return;
        if (!employeeMap.has(uid)) {
          employeeMap.set(uid, {
            name: r.userId.name,
            employeeId: r.userId.employeeId || `EMP-${uid.slice(-4)}`,
            podName: r.podId?.name || 'Unassigned',
            brandName: r.brandId?.name || '',
            processName: r.processId?.name || '',
            shiftsByDate: {},
            totalShifts: 0
          });
        }
        const emp = employeeMap.get(uid);
        const shiftTag = `${r.brandId?.code || r.brandId?.name}: ${r.processId?.code || r.processId?.name} (${r.startTime}-${r.endTime})${r.source?.includes('MANUAL') ? ' [M]' : ''}`;
        if (!emp.shiftsByDate[r.date]) emp.shiftsByDate[r.date] = [];
        emp.shiftsByDate[r.date].push(shiftTag);
        emp.totalShifts += 1;
      });

      const sortedEmployees = Array.from(employeeMap.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );

      const headers = [
        'Employee Name',
        'Employee ID',
        'Pod',
        'Primary Brand',
        'Primary Process',
        ...dayHeaders,
        'Total Shifts'
      ];

      const csvDataRows = sortedEmployees.map((emp) => {
        const dateCells = dayKeys.map((dk) =>
          escapeCsv(emp.shiftsByDate[dk]?.length ? emp.shiftsByDate[dk].join(' | ') : 'OFF')
        );
        return [
          escapeCsv(emp.name),
          escapeCsv(emp.employeeId),
          escapeCsv(emp.podName),
          escapeCsv(emp.brandName),
          escapeCsv(emp.processName),
          ...dateCells,
          escapeCsv(emp.totalShifts)
        ].join(',');
      });

      const dailyActiveCounts = dayKeys.map((dk) => {
        let count = 0;
        sortedEmployees.forEach((emp) => {
          if (emp.shiftsByDate[dk]?.length) count += emp.shiftsByDate[dk].length;
        });
        return escapeCsv(count);
      });

      const summaryRow = [
        escapeCsv('TOTAL ACTIVE SHIFTS'),
        escapeCsv(''),
        escapeCsv(''),
        escapeCsv(''),
        escapeCsv(''),
        ...dailyActiveCounts,
        escapeCsv(rows.length)
      ].join(',');

      const csvContent = '\uFEFF' + [headers.join(','), ...csvDataRows, summaryRow].join('\r\n');

      await logAuditEvent(
        req.user.id,
        'EXPORT_ROSTER_CSV',
        'ROSTER',
        id,
        `Exported monthly matrix CSV for roster #${id} (${sortedEmployees.length} staff, ${rows.length} shifts)`
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="roster_${roster.month}_schedule_matrix.csv"`);
      return res.status(200).send(csvContent);
    } catch (error) {
      console.error('[rosterController.exportAssignments Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to export assignments CSV.' });
    }
  },

  /**
   * Export Coverage & Shortage Report as CSV
   */
  exportCoverageReport: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const roster = await Roster.findById(id).lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });
      if (req.user.role !== 'ADMIN' && !isOwnPodRoster(req.user, roster)) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. Coverage reports are limited to your assigned pod.'
        });
      }

      const targetVersionId = await resolveTargetVersionId(id, req.query.versionId);
      if (!targetVersionId) {
        return res.status(404).json({ success: false, message: 'No roster version found to export coverage.' });
      }

      const gapDocs = await CoverageGap.find({ rosterVersionId: targetVersionId })
        .populate('brandId', 'name')
        .populate('processId', 'name')
        .lean();

      gapDocs.sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return (a.brandId?.name || '').localeCompare(b.brandId?.name || '');
      });

      const headers = [
        'Date',
        'Brand',
        'Process',
        'Required Staffing',
        'Assigned Staffing',
        'Shortage',
        'Operational Reason',
        'Actionable Recommendation'
      ];
      const csvRows = [
        headers.join(','),
        ...gapDocs.map((g) =>
          [
            escapeCsv(g.date),
            escapeCsv(g.brandId?.name || ''),
            escapeCsv(g.processId?.name || ''),
            g.requiredStaffing,
            g.assignedStaffing,
            g.shortage,
            escapeCsv(g.reason),
            escapeCsv(g.recommendation)
          ].join(',')
        )
      ];

      await logAuditEvent(
        req.user.id,
        'EXPORT_COVERAGE_CSV',
        'ROSTER',
        id,
        `Exported coverage report CSV for roster #${id} (${gapDocs.length} gaps)`
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="roster_${roster.month}_coverage_report.csv"`);
      return res.status(200).send(csvRows.join('\r\n'));
    } catch (error) {
      console.error('[rosterController.exportCoverageReport Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to export coverage report CSV.' });
    }
  },

  /**
   * Validate a roster version
   */
  validateRoster: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const roster = await Roster.findById(id).lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = req.body.versionId && isValidId(req.body.versionId)
        ? String(req.body.versionId)
        : null;
      if (!targetVersionId) {
        const curVer = await RosterVersion.findOne({
          rosterId: id,
          versionNumber: roster.currentVersion
        })
          .select('_id')
          .lean();
        targetVersionId = curVer?._id?.toString() || null;
      }

      const result = await rosterValidationService.validateVersion({
        rosterId: id,
        versionId: targetVersionId
      });

      await logAuditEvent(
        req.user.id,
        'VALIDATE_ROSTER',
        'ROSTER',
        id,
        `Validated roster #${id} (valid for publish: ${result.isValidForPublish})`
      );

      return res.json(result);
    } catch (error) {
      console.error('[rosterController.validateRoster Error]', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Publish a roster version
   */
  publishRoster: async (req, res) => {
    try {
      if (req.user?.role !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Super Admin authorization required to publish rosters.'
        });
      }

      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const { versionId, notes = '' } = req.body;
      const roster = await Roster.findById(id).lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      const targetVersionId = await resolveTargetVersionId(id, versionId);
      const result = await rosterValidationService.publishVersion({
        rosterId: id,
        versionId: targetVersionId,
        publishedBy: req.user.id,
        notes
      });

      return res.json(result);
    } catch (error) {
      console.error('[rosterController.publishRoster Error]', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Modify assignment (Add, Swap, or Remove)
   */
  modifyAssignment: async (req, res) => {
    try {
      const { id } = req.params;
      const assignmentId = req.params.assignmentId || null;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const {
        versionId,
        action = 'REPLACE',
        brandId,
        processId,
        date,
        reason = 'Supervisor shift adjustment'
      } = req.body;

      const roster = await Roster.findById(id).lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      const targetVersionId = await resolveTargetVersionId(id, versionId, assignmentId);
      const rawUserId = req.body.userId || req.body.replacementUserId;
      const targetUserId = rawUserId && isValidId(rawUserId) ? String(rawUserId) : null;

      const result = await rosterValidationService.modifyAssignment({
        rosterId: id,
        versionId: targetVersionId,
        assignmentId: assignmentId && isValidId(assignmentId) ? String(assignmentId) : null,
        action,
        userId: targetUserId,
        brandId: brandId && isValidId(brandId) ? String(brandId) : null,
        processId: processId && isValidId(processId) ? String(processId) : null,
        date,
        modifiedBy: req.user.id,
        reason
      });

      return res.json(result);
    } catch (error) {
      console.error('[rosterController.modifyAssignment Error]', error);
      const status = error.statusCode || (error.code === 11000 ? 409 : 400);
      return res.status(status).json({ success: false, message: error.message });
    }
  },

  /**
   * Regenerate Roster (Creates a new version)
   */
  regenerateRoster: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const { changeNotes = 'Regenerated by Admin' } = req.body;
      const roster = await Roster.findById(id).lean();
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      const result = await rosterGenerationService.generateMonthlyRoster({
        month: roster.month,
        year: roster.year,
        scope: roster.scope,
        scopeId: roster.scopeId || null,
        generatedBy: req.user.id,
        targetRosterId: id,
        changeNotes
      });

      return res.status(201).json({
        success: true,
        message: `Roster #${id} regenerated into version ${result.versionNumber}.`,
        ...result
      });
    } catch (error) {
      console.error('[rosterController.regenerateRoster Error]', error);
      const status = error.statusCode || (error.code === 11000 ? 409 : 400);
      return res.status(status).json({ success: false, message: error.message });
    }
  },

  /**
   * Get version history
   */
  getVersions: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }

      const versionDocs = await RosterVersion.find({ rosterId: id })
        .populate('createdBy', 'name')
        .sort({ versionNumber: -1 })
        .lean();

      const includeSummary = req.user.role === 'ADMIN';
      const versions = versionDocs.map((version) => serializeVersion(version, includeSummary));
      return res.json({ success: true, count: versions.length, versions });
    } catch (error) {
      console.error('[rosterController.getVersions Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch version history.' });
    }
  },

  /**
   * Compare two versions
   */
  compareVersions: async (req, res) => {
    try {
      const { id } = req.params;
      const { v1, v2 } = req.query;

      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid roster ID.' });
      }
      if (!v1 || !v2) {
        return res.status(400).json({
          success: false,
          message: 'v1 and v2 version numbers or IDs are required.'
        });
      }

      const buildVersionQuery = (v) =>
        isValidId(v)
          ? { rosterId: id, _id: v }
          : { rosterId: id, versionNumber: parseInt(v, 10) };

      const [ver1, ver2] = await Promise.all([
        RosterVersion.findOne(buildVersionQuery(v1)).lean(),
        RosterVersion.findOne(buildVersionQuery(v2)).lean()
      ]);

      if (!ver1 || !ver2) {
        return res.status(404).json({ success: false, message: 'One or both versions not found.' });
      }

      const assignmentScope = await buildRosterAssignmentScope(req.user);
      const [assign1, assign2] = await Promise.all([
        RosterAssignment.find({
          rosterVersionId: ver1._id,
          status: { $ne: 'CANCELLED' },
          ...(assignmentScope || {})
        }).lean(),
        RosterAssignment.find({
          rosterVersionId: ver2._id,
          status: { $ne: 'CANCELLED' },
          ...(assignmentScope || {})
        }).lean()
      ]);

      const keyOf = (a) =>
        `${a.userId.toString()}_${a.brandId.toString()}_${a.processId.toString()}_${a.date}`;
      const key1 = new Set(assign1.map(keyOf));
      const key2 = new Set(assign2.map(keyOf));

      const formatAssign = (a) => ({
        id: a._id.toString(),
        user_id: a.userId.toString(),
        brand_id: a.brandId.toString(),
        process_id: a.processId.toString(),
        date: a.date,
        shift_type: a.shiftType,
        source: a.source,
        status: a.status
      });

      const added = assign2.filter((a) => !key1.has(keyOf(a))).map(formatAssign);
      const removed = assign1.filter((a) => !key2.has(keyOf(a))).map(formatAssign);

      return res.json({
        success: true,
        rosterId: id,
        v1: ver1.versionNumber,
        v2: ver2.versionNumber,
        differencesCount: added.length + removed.length,
        addedInV2: added,
        removedInV2: removed
      });
    } catch (error) {
      console.error('[rosterController.compareVersions Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to compare versions.' });
    }
  }
};

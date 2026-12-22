import mongoose from 'mongoose';
import {
  Pod,
  PodMembership,
  Brand,
  EmployeeAssignment,
  RosterAssignment,
  LeaveRequest,
  RosterChangeRequest
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';
import { analyticsService } from '../services/roster/analyticsService.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

async function resolvePodId(req) {
  if (req.user?.podId && isValidId(req.user.podId)) return String(req.user.podId);
  const leadPod = await Pod.findOne({ leadId: req.user.id }).select('_id').lean();
  if (leadPod) return leadPod._id.toString();
  const pm = await PodMembership.findOne({ userId: req.user.id }).select('podId').lean();
  if (pm?.podId) return pm.podId.toString();
  const firstPod = await Pod.findOne({}).select('_id').lean();
  return firstPod ? firstPod._id.toString() : null;
}

export const podLeadController = {
  getPodMetrics: async (req, res) => {
    try {
      const podId = await resolvePodId(req);
      const kpis = await analyticsService.getOperationalKPIs({ role: 'POD_LEAD', podId });
      return res.json({ success: true, metrics: { ...kpis, podId } });
    } catch (error) {
      console.error('[PodLead getPodMetrics Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to load pod metrics.' });
    }
  },

  getPodAnalytics: async (req, res) => {
    try {
      const podId = await resolvePodId(req);
      const { rosterId, versionId } = req.query;
      const analytics = await analyticsService.getRosterAnalytics({
        rosterId: isValidId(rosterId) ? String(rosterId) : null,
        versionId: isValidId(versionId) ? String(versionId) : null,
        podId
      });
      return res.json({ success: true, analytics });
    } catch (error) {
      console.error('[PodLead getPodAnalytics Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to load pod analytics.' });
    }
  },

  getMyPod: async (req, res) => {
    try {
      const podId = await resolvePodId(req);
      if (!podId) {
        return res.json({ success: true, pod: null, brands: [], message: 'No active pod assigned.' });
      }

      const [podDoc, memberCount, memberIds] = await Promise.all([
        Pod.findById(podId).populate('leadId', 'name email').lean(),
        PodMembership.countDocuments({ podId }),
        PodMembership.distinct('userId', { podId })
      ]);

      const brandIds = memberIds.length
        ? await EmployeeAssignment.distinct('brandId', { userId: { $in: memberIds } })
        : [];
      const brandDocs = brandIds.length
        ? await Brand.find({ _id: { $in: brandIds } }).lean()
        : [];

      const pod = podDoc
        ? {
            id: podDoc._id.toString(),
            name: podDoc.name,
            code: podDoc.code,
            description: podDoc.description || '',
            created_at: podDoc.createdAt,
            lead_name: podDoc.leadId?.name || null,
            lead_email: podDoc.leadId?.email || null,
            member_count: memberCount
          }
        : null;

      const brands = brandDocs.map((b) => ({
        id: b._id.toString(),
        name: b.name,
        code: b.code,
        operating_calendar: b.operatingCalendar,
        allocation_type: b.allocationType
      }));

      return res.json({ success: true, pod, brands });
    } catch (error) {
      console.error('[GetMyPod Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pod details.' });
    }
  },

  getPodMembers: async (req, res) => {
    try {
      const podId = await resolvePodId(req);
      if (!podId) {
        return res.json({ success: true, podId: null, members: [] });
      }

      const membershipDocs = await PodMembership.find({ podId })
        .populate('userId', 'name email phone isActive role')
        .lean();

      const memberUsers = membershipDocs.filter((m) => m.userId && m.userId.role === 'EMPLOYEE');
      const userIds = memberUsers.map((m) => m.userId._id);
      const assignments = userIds.length
        ? await EmployeeAssignment.find({ userId: { $in: userIds }, status: 'ACTIVE' })
            .populate('brandId', 'name code')
            .populate('processId', 'code')
            .lean()
        : [];

      const assignByUser = new Map();
      for (const a of assignments) {
        const uid = a.userId.toString();
        if (!assignByUser.has(uid) || a.isPrimary) {
          assignByUser.set(uid, a);
        }
      }

      const members = memberUsers
        .map((m) => {
          const u = m.userId;
          const ea = assignByUser.get(u._id.toString());
          return {
            id: u._id.toString(),
            name: u.name,
            email: u.email,
            phone: u.phone || null,
            is_active: Boolean(u.isActive),
            is_lead: Boolean(m.isLead),
            joined_at: m.joinedAt,
            assigned_brand: ea?.brandId?.name || null,
            brand_code: ea?.brandId?.code || null,
            process_code: ea?.processId?.code || null,
            assignment_type: ea?.assignmentType || null
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      return res.json({ success: true, podId, members });
    } catch (error) {
      console.error('[GetPodMembers Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pod members.' });
    }
  },

  getPodRoster: async (req, res) => {
    try {
      const podId = await resolvePodId(req);
      const month = req.query.month || '2026-11';
      if (!podId) {
        return res.json({ success: true, podId: null, month, schedules: [] });
      }

      const docs = await RosterAssignment.find({
        podId,
        date: { $regex: `^${month}-` },
        status: { $ne: 'CANCELLED' }
      })
        .populate('userId', 'name')
        .populate('brandId', 'name code')
        .populate('processId', 'code')
        .lean();

      const schedules = docs
        .map((rs) => ({
          id: rs._id.toString(),
          date: rs.date,
          shift_type: rs.shiftType,
          status: rs.status,
          user_id: rs.userId?._id?.toString() || null,
          employee_name: rs.userId?.name || null,
          brand_name: rs.brandId?.name || null,
          brand_code: rs.brandId?.code || null,
          process_code: rs.processId?.code || null
        }))
        .sort((a, b) => {
          const n = (a.employee_name || '').localeCompare(b.employee_name || '');
          return n !== 0 ? n : a.date.localeCompare(b.date);
        });

      return res.json({ success: true, podId, month, schedules });
    } catch (error) {
      console.error('[GetPodRoster Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pod roster.' });
    }
  },

  getPodLeaves: async (req, res) => {
    try {
      const podId = await resolvePodId(req);
      if (!podId) {
        return res.json({ success: true, podId: null, leaves: [] });
      }

      const podUserIds = await PodMembership.distinct('userId', { podId });
      const docs = await LeaveRequest.find({ userId: { $in: podUserIds } })
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .lean();

      const leaves = docs.map((lr) => ({
        id: lr._id.toString(),
        leave_type: lr.leaveType,
        start_date: lr.startDate,
        end_date: lr.endDate,
        reason: lr.reason,
        status: lr.status,
        pod_lead_recommendation: lr.podLeadRecommendation || null,
        review_notes: lr.reviewNotes || lr.approvalComments || null,
        created_at: lr.createdAt,
        user_id: lr.userId?._id?.toString() || null,
        employee_name: lr.userId?.name || null,
        employee_email: lr.userId?.email || null
      }));

      return res.json({ success: true, podId, leaves });
    } catch (error) {
      console.error('[GetPodLeaves Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pod leave requests.' });
    }
  },

  recommendLeave: async (req, res) => {
    try {
      const { id } = req.params;
      const { recommendation, notes } = req.body;
      const podId = req.user.podId;

      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid leave request ID.' });
      }
      if (!['APPROVE', 'REJECT'].includes(recommendation)) {
        return res.status(400).json({ success: false, message: "Recommendation must be 'APPROVE' or 'REJECT'." });
      }

      const leave = await LeaveRequest.findById(id);
      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }

      const membership = await PodMembership.findOne({ userId: leave.userId }).select('podId').lean();
      if (req.user.role !== 'ADMIN' && (!membership || String(membership.podId) !== String(podId))) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. You can only recommend decisions on leaves for your assigned pod members.'
        });
      }

      leave.podLeadRecommendation = recommendation;
      leave.status = 'RECOMMENDED';
      if (notes) leave.reviewNotes = notes;
      await leave.save();

      await logAuditEvent(
        req.user.id,
        'RECOMMEND_LEAVE',
        'LEAVE',
        id,
        `Pod Lead recommended ${recommendation} for leave #${id}`
      );

      return res.json({
        success: true,
        message: `Recommendation '${recommendation}' submitted to Operations Admin.`
      });
    } catch (error) {
      console.error('[RecommendLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit recommendation.' });
    }
  },

  submitChangeRequest: async (req, res) => {
    try {
      const targetUserId = req.body.targetUserId || req.body.userId;
      const { date, proposedShift, reason } = req.body;
      const currentShift = req.body.currentShift || 'GENERAL';
      const podId = await resolvePodId(req);

      if (!isValidId(targetUserId) || !date || !proposedShift || !reason) {
        return res.status(400).json({
          success: false,
          message: 'Employee, date, proposed shift, and justification reason are required.'
        });
      }

      if (podId) {
        const membership = await PodMembership.findOne({ userId: targetUserId }).select('podId').lean();
        if (membership && String(membership.podId) !== String(podId)) {
          return res.status(403).json({ success: false, message: 'Target employee is not a member of your pod.' });
        }
      }

      const created = await RosterChangeRequest.create({
        podId: podId || null,
        requestedBy: req.user.id,
        targetUserId,
        date,
        currentShift,
        proposedShift,
        reason: reason.trim(),
        status: 'PENDING'
      });

      await logAuditEvent(
        req.user.id,
        'SUBMIT_ROSTER_CHANGE',
        'ROSTER_CHANGE_REQUESTS',
        created._id.toString(),
        `Change requested for user ${targetUserId} on ${date}`
      );

      return res.status(201).json({
        success: true,
        message: 'Roster change request submitted to Operations Admin for approval.',
        requestId: created._id.toString()
      });
    } catch (error) {
      console.error('[SubmitChangeRequest Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit roster change request.' });
    }
  },

  getChangeRequests: async (req, res) => {
    try {
      const podId = await resolvePodId(req);
      if (!podId) {
        return res.json({ success: true, requests: [], changeRequests: [] });
      }

      const docs = await RosterChangeRequest.find({ podId })
        .populate('targetUserId', 'name')
        .sort({ createdAt: -1 })
        .lean();

      const requests = docs.map((rcr) => ({
        id: rcr._id.toString(),
        date: rcr.date,
        current_shift: rcr.currentShift,
        proposed_shift: rcr.proposedShift,
        reason: rcr.reason,
        status: rcr.status,
        created_at: rcr.createdAt,
        employee_name: rcr.targetUserId?.name || 'Employee'
      }));

      return res.json({ success: true, requests, changeRequests: requests });
    } catch (error) {
      console.error('[GetChangeRequests Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve change requests.' });
    }
  }
};

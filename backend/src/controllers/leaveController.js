import mongoose from 'mongoose';
import {
  User,
  PodMembership,
  LeaveRequest,
  LeavePolicy,
  EmployeeLeaveBalance,
  LEAVE_STATUSES
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';
import { notificationService } from '../services/notificationService.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

function isValidCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function ensurePodLeadLeaveScope(req, res, leave) {
  if (req.user.role !== 'POD_LEAD') return true;
  if (!isValidId(req.user.podId)) {
    res.status(403).json({
      success: false,
      message: 'Forbidden. You are not assigned to a pod.'
    });
    return false;
  }

  const membership = await PodMembership.exists({
    userId: leave.userId,
    podId: req.user.podId
  });
  if (!membership) {
    res.status(403).json({
      success: false,
      message: 'Forbidden. You can only review leave requests for your assigned pod members.'
    });
    return false;
  }
  return true;
}

function calculateDays(startDateStr, endDateStr, isHalfDay = false) {
  if (isHalfDay) return 0.5;
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(diffDays, 1);
}

function serializeLeave(lr, membershipMap = new Map()) {
  const uid = lr.userId?._id?.toString() || lr.userId?.toString() || null;
  const membership = uid ? membershipMap.get(uid) : null;
  const approverId = lr.approverId?._id?.toString() || lr.approverId?.toString() || null;
  const reviewedBy = lr.reviewedBy?._id?.toString() || lr.reviewedBy?.toString() || null;

  return {
    // camelCase canonical fields
    id: lr._id.toString(),
    userId: uid,
    leaveType: lr.leaveType,
    startDate: lr.startDate,
    endDate: lr.endDate,
    durationDays: lr.durationDays,
    isHalfDay: Boolean(lr.isHalfDay),
    halfDayPeriod: lr.halfDayPeriod || null,
    reason: lr.reason,
    status: lr.status,
    podLeadRecommendation: lr.podLeadRecommendation || null,
    approverId,
    approvalComments: lr.approvalComments || null,
    reviewedBy,
    reviewedAt: lr.reviewedAt || null,
    cancelledAt: lr.cancelledAt || null,
    createdAt: lr.createdAt,
    updatedAt: lr.updatedAt,
    // snake_case compatibility keys used by legacy dashboards
    user_id: uid,
    leave_type: lr.leaveType,
    start_date: lr.startDate,
    end_date: lr.endDate,
    duration_days: lr.durationDays,
    is_half_day: Boolean(lr.isHalfDay),
    half_day_period: lr.halfDayPeriod || null,
    pod_lead_recommendation: lr.podLeadRecommendation || null,
    approver_id: approverId,
    approval_comments: lr.approvalComments || null,
    reviewed_by: reviewedBy,
    review_notes: lr.reviewNotes || lr.approvalComments || null,
    reviewed_at: lr.reviewedAt || null,
    cancelled_at: lr.cancelledAt || null,
    created_at: lr.createdAt,
    updated_at: lr.updatedAt,
    // populated user & pod details
    employee_name: lr.userId?.name || null,
    employee_email: lr.userId?.email || null,
    employee_id: lr.userId?.employeeId || null,
    pod_id: membership?.podId?._id?.toString() || null,
    pod_name: membership?.podId?.name || null
  };
}

async function ensureBalanceDoc(userId, leaveType, year) {
  let bal = await EmployeeLeaveBalance.findOne({ userId, leaveType, year });
  if (!bal) {
    const policy = await LeavePolicy.findOne({ leaveType }).lean();
    const allowance = policy?.annualAllowance ?? 12.0;
    bal = await EmployeeLeaveBalance.create({
      userId,
      leaveType,
      year,
      allocatedDays: allowance,
      usedDays: 0,
      pendingDays: 0,
      remainingDays: allowance
    });
  }
  return bal;
}

export const leaveController = {
  /**
   * Get Leave Policies catalog
   */
  getLeavePolicies: async (req, res) => {
    try {
      const docs = await LeavePolicy.find({}).sort({ isPaid: -1, createdAt: 1 }).lean();
      const policies = docs.map((p) => ({
        id: p._id.toString(),
        leave_type: p.leaveType,
        name: p.name,
        annual_allowance: p.annualAllowance,
        is_paid: Boolean(p.isPaid),
        carry_forward_max: p.carryForwardMax,
        requires_approval: Boolean(p.requiresApproval),
        description: p.description || ''
      }));
      return res.json({ success: true, policies });
    } catch (error) {
      console.error('[leaveController.getLeavePolicies Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch leave policies.' });
    }
  },

  /**
   * Create or update a leave policy (Admin only)
   */
  saveLeavePolicy: async (req, res) => {
    try {
      const {
        id,
        leave_type,
        name,
        annual_allowance,
        is_paid = true,
        carry_forward_max = 0,
        requires_approval = true,
        description = ''
      } = req.body;

      if (!leave_type || !name || annual_allowance === undefined) {
        return res.status(400).json({
          success: false,
          message: 'leave_type, name, and annual_allowance are required.'
        });
      }

      const payload = {
        name: name.trim(),
        annualAllowance: parseFloat(annual_allowance) || 0,
        isPaid: Boolean(is_paid),
        carryForwardMax: parseInt(carry_forward_max, 10) || 0,
        requiresApproval: Boolean(requires_approval),
        description: description ? description.trim() : ''
      };

      if (id && isValidId(id)) {
        await LeavePolicy.updateOne({ _id: id }, { $set: payload });
        await logAuditEvent(req.user.id, 'UPDATE_LEAVE_POLICY', 'LEAVE_POLICY', id, `Updated leave policy ${leave_type}`);
      } else {
        const cleanType = leave_type.trim().toUpperCase();
        const doc = await LeavePolicy.findOneAndUpdate(
          { leaveType: cleanType },
          { $set: { ...payload, leaveType: cleanType } },
          { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        await logAuditEvent(req.user.id, 'CREATE_LEAVE_POLICY', 'LEAVE_POLICY', doc._id.toString(), `Created leave policy ${cleanType}`);
      }

      return res.json({ success: true, message: 'Leave policy saved successfully.' });
    } catch (error) {
      console.error('[leaveController.saveLeavePolicy Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to save leave policy.' });
    }
  },

  /**
   * Get employee leave balances for a year
   */
  getEmployeeBalances: async (req, res) => {
    try {
      const targetUserId = req.params?.userId || req.query?.userId || req.user.id;
      const year = parseInt(req.query?.year, 10) || new Date().getFullYear();

      if (!isValidId(targetUserId)) {
        return res.status(400).json({ success: false, message: 'Invalid user ID.' });
      }

      if (req.user.role === 'EMPLOYEE' && String(req.user.id) !== String(targetUserId)) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. You can only view your own leave balances.'
        });
      }

      if (req.user.role === 'POD_LEAD' && String(req.user.id) !== String(targetUserId)) {
        const member = await PodMembership.exists({ podId: req.user.podId, userId: targetUserId });
        if (!member) {
          return res.status(403).json({
            success: false,
            message: 'Forbidden. Employee is not in your assigned pod.'
          });
        }
      }

      const employee = await User.findById(targetUserId).select('name employeeId').lean();
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      const docs = await EmployeeLeaveBalance.find({ userId: targetUserId, year }).lean();
      const policies = await LeavePolicy.find({}).lean();
      const policyMap = new Map(policies.map((p) => [p.leaveType, p]));

      const balances = docs.map((b) => ({
        id: b._id.toString(),
        user_id: b.userId.toString(),
        leave_type: b.leaveType,
        name: policyMap.get(b.leaveType)?.name || b.leaveType,
        year: b.year,
        allocated_days: b.allocatedDays,
        used_days: b.usedDays,
        pending_days: b.pendingDays,
        remaining_days: b.remainingDays,
        updated_at: b.updatedAt
      }));

      return res.json({
        success: true,
        employee: {
          id: employee._id.toString(),
          name: employee.name,
          employee_id: employee.employeeId || null
        },
        year,
        balances
      });
    } catch (error) {
      console.error('[leaveController.getEmployeeBalances Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve leave balances.' });
    }
  },

  /**
   * List leave requests with optional filters & RBAC scoping
   */
  getLeaveRequests: async (req, res) => {
    try {
      const { status, userId, podId, leaveType } = req.query;
      const filter = {};

      if (status && status !== 'ALL' && LEAVE_STATUSES.includes(status.toUpperCase())) {
        filter.status = status.toUpperCase();
      }
      if (leaveType && leaveType !== 'ALL') {
        filter.leaveType = leaveType.toUpperCase();
      }

      if (req.user.role === 'EMPLOYEE') {
        filter.userId = req.user.id;
      } else if (req.user.role === 'POD_LEAD') {
        const podMemberIds = req.user.podId
          ? await PodMembership.distinct('userId', { podId: req.user.podId })
          : [];
        const allowed = [...podMemberIds.map(String), String(req.user.id)];
        if (userId && isValidId(userId)) {
          if (!allowed.includes(String(userId))) {
            return res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your pod.' });
          }
          filter.userId = userId;
        } else {
          filter.userId = { $in: allowed };
        }
      } else {
        if (userId && isValidId(userId)) {
          filter.userId = userId;
        } else if (podId && isValidId(podId)) {
          const podMemberIds = await PodMembership.distinct('userId', { podId });
          filter.userId = { $in: podMemberIds };
        }
      }

      const docs = await LeaveRequest.find(filter)
        .populate('userId', 'name email employeeId')
        .sort({ createdAt: -1 })
        .lean();

      const uids = docs.filter((d) => d.userId).map((d) => d.userId._id);
      const memberships = uids.length
        ? await PodMembership.find({ userId: { $in: uids } }).populate('podId', 'name').lean()
        : [];
      const membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));

      const leaves = docs.map((d) => serializeLeave(d, membershipMap));
      return res.json({ success: true, count: leaves.length, leaves });
    } catch (error) {
      console.error('[leaveController.getLeaveRequests Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve leave requests.' });
    }
  },

  /**
   * Apply for a new leave request
   */
  applyLeave: async (req, res) => {
    try {
      const targetUserId =
        req.user.role === 'ADMIN' && req.body.userId && isValidId(req.body.userId)
          ? String(req.body.userId)
          : req.user.id;

      const leaveType = (req.body.leaveType || req.body.leave_type || 'CASUAL').toUpperCase();
      const startDate = req.body.startDate ?? req.body.start_date ?? '';
      const endDate = req.body.endDate ?? req.body.end_date ?? startDate;
      const isHalfDay = Boolean(req.body.isHalfDay ?? req.body.is_half_day);
      const halfDayPeriod = isHalfDay ? (req.body.halfDayPeriod || req.body.half_day_period || 'FIRST_HALF') : null;
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';

      if (!startDate || !endDate || !reason) {
        return res.status(400).json({
          success: false,
          message: 'startDate, endDate, and reason are required.'
        });
      }

      if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate)) {
        return res.status(400).json({
          success: false,
          message: 'startDate and endDate must be valid calendar dates in YYYY-MM-DD format.'
        });
      }

      if (endDate < startDate) {
        return res.status(400).json({
          success: false,
          message: 'End date cannot precede start date.'
        });
      }

      const overlappingLeave = await LeaveRequest.exists({
        userId: targetUserId,
        status: { $in: ['PENDING', 'RECOMMENDED', 'APPROVED'] },
        startDate: { $lte: endDate },
        endDate: { $gte: startDate }
      });
      if (overlappingLeave) {
        return res.status(409).json({
          success: false,
          message: 'This leave request overlaps an existing pending, recommended, or approved leave request.'
        });
      }

      const durationDays = calculateDays(startDate, endDate, isHalfDay);
      const podLeadRecommendation =
        req.user.role === 'POD_LEAD' && ['APPROVE', 'REJECT'].includes(req.body.podLeadRecommendation)
          ? req.body.podLeadRecommendation
          : null;

      const created = await LeaveRequest.create({
        userId: targetUserId,
        leaveType,
        startDate,
        endDate,
        durationDays,
        isHalfDay,
        halfDayPeriod,
        reason,
        status: 'PENDING',
        podLeadRecommendation
      });

      // Increment pending days in balance (best effort)
      try {
        const year = parseInt(startDate.slice(0, 4), 10) || new Date().getFullYear();
        const bal = await ensureBalanceDoc(targetUserId, leaveType, year);
        bal.pendingDays += durationDays;
        bal.remainingDays = Math.max(0, bal.allocatedDays - bal.usedDays - bal.pendingDays);
        await bal.save();
      } catch {
        // Non-blocking
      }

      await logAuditEvent(
        req.user.id,
        'APPLY_LEAVE',
        'LEAVE',
        created._id.toString(),
        `Leave request submitted (${leaveType}, ${startDate} to ${endDate}, ${durationDays} day(s))`
      );

      await notificationService.createNotification({
        role: 'ADMIN',
        type: 'LEAVE_SUBMITTED',
        title: 'New Leave Request',
        message: `${req.user.name} requested ${durationDays} day(s) of ${leaveType} leave (${startDate} – ${endDate}).`,
        link: '/admin?tab=leaves',
        metadata: { leaveId: created._id.toString() }
      });

      const populated = await LeaveRequest.findById(created._id)
        .populate('userId', 'name email employeeId')
        .lean();

      return res.status(201).json({
        success: true,
        message: 'Leave request submitted successfully.',
        leave: serializeLeave(populated)
      });
    } catch (error) {
      console.error('[leaveController.applyLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit leave request.' });
    }
  },

  /**
   * Cancel a leave request
   */
  cancelLeave: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid leave request ID.' });
      }

      const leave = await LeaveRequest.findById(id);
      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }

      if (req.user.role !== 'ADMIN' && String(leave.userId) !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only cancel your own leave requests.' });
      }

      if (['CANCELLED', 'REJECTED'].includes(leave.status)) {
        return res.status(400).json({ success: false, message: `Leave request is already ${leave.status}.` });
      }

      const previousStatus = leave.status;
      leave.status = 'CANCELLED';
      leave.cancelledAt = new Date();
      await leave.save();

      // Restore balance
      try {
        const year = parseInt(leave.startDate.slice(0, 4), 10) || new Date().getFullYear();
        const bal = await ensureBalanceDoc(leave.userId, leave.leaveType, year);
        if (previousStatus === 'APPROVED') {
          bal.usedDays = Math.max(0, bal.usedDays - leave.durationDays);
        } else {
          bal.pendingDays = Math.max(0, bal.pendingDays - leave.durationDays);
        }
        bal.remainingDays = Math.max(0, bal.allocatedDays - bal.usedDays - bal.pendingDays);
        await bal.save();
      } catch {
        // Non-blocking
      }

      await logAuditEvent(
        req.user.id,
        'CANCEL_LEAVE',
        'LEAVE',
        id,
        `Cancelled leave request #${id} (${leave.leaveType}, ${leave.startDate} to ${leave.endDate})`,
        previousStatus,
        'CANCELLED'
      );

      const populated = await LeaveRequest.findById(id)
        .populate('userId', 'name email employeeId')
        .lean();

      return res.json({
        success: true,
        message: 'Leave request cancelled successfully.',
        leave: serializeLeave(populated)
      });
    } catch (error) {
      console.error('[leaveController.cancelLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to cancel leave request.' });
    }
  },

  /**
   * Approve a leave request (Admin or Pod Lead)
   */
  approveLeave: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid leave request ID.' });
      }

      const leave = await LeaveRequest.findById(id);
      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }
      if (!(await ensurePodLeadLeaveScope(req, res, leave))) return;

      if (leave.status === 'APPROVED') {
        return res.status(400).json({ success: false, message: 'Leave request is already approved.' });
      }

      const previousStatus = leave.status;
      const comments = req.body.comments || req.body.approvalComments || leave.podLeadRecommendation || null;

      leave.status = 'APPROVED';
      leave.approverId = req.user.id;
      leave.reviewedBy = req.user.id;
      leave.approvalComments = comments;
      leave.reviewNotes = comments;
      leave.reviewedAt = new Date();
      await leave.save();

      // Update balance
      try {
        const year = parseInt(leave.startDate.slice(0, 4), 10) || new Date().getFullYear();
        const bal = await ensureBalanceDoc(leave.userId, leave.leaveType, year);
        bal.pendingDays = Math.max(0, bal.pendingDays - leave.durationDays);
        bal.usedDays += leave.durationDays;
        bal.remainingDays = Math.max(0, bal.allocatedDays - bal.usedDays - bal.pendingDays);
        await bal.save();
      } catch {
        // Non-blocking
      }

      await logAuditEvent(
        req.user.id,
        'APPROVE_LEAVE',
        'LEAVE',
        id,
        `Approved leave request #${id} (${leave.leaveType}, ${leave.startDate} to ${leave.endDate})`,
        previousStatus,
        'APPROVED',
        comments
      );

      await notificationService.createNotification({
        userId: leave.userId,
        type: 'LEAVE_APPROVED',
        title: 'Leave Request Approved',
        message: `Your ${leave.leaveType} leave (${leave.startDate} – ${leave.endDate}) has been approved.`,
        link: '/employee?tab=leaves',
        metadata: { leaveId: id }
      });

      const populated = await LeaveRequest.findById(id)
        .populate('userId', 'name email employeeId')
        .lean();

      return res.json({
        success: true,
        message: 'Leave request approved successfully.',
        leave: serializeLeave(populated)
      });
    } catch (error) {
      console.error('[leaveController.approveLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to approve leave request.' });
    }
  },

  /**
   * Reject a leave request (Admin or Pod Lead)
   */
  rejectLeave: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) {
        return res.status(400).json({ success: false, message: 'Invalid leave request ID.' });
      }

      const leave = await LeaveRequest.findById(id);
      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }
      if (!(await ensurePodLeadLeaveScope(req, res, leave))) return;

      if (leave.status === 'REJECTED') {
        return res.status(400).json({ success: false, message: 'Leave request is already rejected.' });
      }

      const previousStatus = leave.status;
      const comments = req.body.comments || req.body.approvalComments || req.body.reason || null;

      leave.status = 'REJECTED';
      leave.approverId = req.user.id;
      leave.reviewedBy = req.user.id;
      leave.approvalComments = comments;
      leave.reviewNotes = comments;
      leave.reviewedAt = new Date();
      await leave.save();

      // Release pending balance
      try {
        const year = parseInt(leave.startDate.slice(0, 4), 10) || new Date().getFullYear();
        const bal = await ensureBalanceDoc(leave.userId, leave.leaveType, year);
        if (previousStatus === 'APPROVED') {
          bal.usedDays = Math.max(0, bal.usedDays - leave.durationDays);
        } else {
          bal.pendingDays = Math.max(0, bal.pendingDays - leave.durationDays);
        }
        bal.remainingDays = Math.max(0, bal.allocatedDays - bal.usedDays - bal.pendingDays);
        await bal.save();
      } catch {
        // Non-blocking
      }

      await logAuditEvent(
        req.user.id,
        'REJECT_LEAVE',
        'LEAVE',
        id,
        `Rejected leave request #${id} (${leave.leaveType}, ${leave.startDate} to ${leave.endDate})`,
        previousStatus,
        'REJECTED',
        comments
      );

      await notificationService.createNotification({
        userId: leave.userId,
        type: 'LEAVE_REJECTED',
        title: 'Leave Request Rejected',
        message: `Your ${leave.leaveType} leave (${leave.startDate} – ${leave.endDate}) was rejected.${comments ? ` Note: ${comments}` : ''}`,
        link: '/employee?tab=leaves',
        metadata: { leaveId: id }
      });

      const populated = await LeaveRequest.findById(id)
        .populate('userId', 'name email employeeId')
        .lean();

      return res.json({
        success: true,
        message: 'Leave request rejected successfully.',
        leave: serializeLeave(populated)
      });
    } catch (error) {
      console.error('[leaveController.rejectLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to reject leave request.' });
    }
  }
};

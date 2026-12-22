import mongoose from 'mongoose';
import {
  User,
  PodMembership,
  EmployeeAssignment,
  RosterAssignment,
  LeaveRequest,
  AvailabilityRestriction
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

export const employeeController = {
  getProfile: async (req, res) => {
    try {
      const userId = req.user.id;
      const [userDoc, membership, assignmentDocs] = await Promise.all([
        User.findById(userId).lean(),
        PodMembership.findOne({ userId })
          .populate({ path: 'podId', populate: { path: 'leadId', select: 'name email' } })
          .lean(),
        EmployeeAssignment.find({ userId })
          .populate('brandId', 'name code operatingCalendar')
          .populate('processId', 'name code')
          .lean()
      ]);

      const pod = membership?.podId || null;
      const profile = userDoc
        ? {
            id: userDoc._id.toString(),
            employee_id: userDoc.employeeId || null,
            name: userDoc.name,
            email: userDoc.email,
            phone: userDoc.phone || null,
            designation: userDoc.designation || null,
            department: userDoc.department || null,
            employment_type: userDoc.employmentType || null,
            status: userDoc.status,
            joining_date: userDoc.joiningDate || null,
            work_location: userDoc.workLocation || null,
            created_at: userDoc.createdAt,
            role: userDoc.role,
            pod_id: pod?._id?.toString() || null,
            pod_name: pod?.name || null,
            pod_code: pod?.code || null,
            pod_lead_name: pod?.leadId?.name || null,
            pod_lead_email: pod?.leadId?.email || null
          }
        : null;

      const assignments = assignmentDocs.map((ea) => ({
        id: ea._id.toString(),
        brand_name: ea.brandId?.name || null,
        brand_code: ea.brandId?.code || null,
        operating_calendar: ea.brandId?.operatingCalendar || null,
        process_name: ea.processId?.name || null,
        process_code: ea.processId?.code || null,
        assignment_type: ea.assignmentType,
        is_primary: ea.isPrimary
      }));

      return res.json({ success: true, profile, assignments });
    } catch (error) {
      console.error('[GetEmployeeProfile Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve profile.' });
    }
  },

  getMyRoster: async (req, res) => {
    try {
      const userId = req.user.id;
      const month = req.query.month || '2026-11';

      const docs = await RosterAssignment.find({
        userId,
        date: { $regex: `^${month}-` },
        status: { $ne: 'CANCELLED' }
      })
        .populate('brandId', 'name code')
        .populate('processId', 'name code')
        .sort({ date: 1 })
        .lean();

      const schedules = docs.map((ra) => ({
        id: ra._id.toString(),
        date: ra.date,
        shift_type: ra.shiftType,
        status: ra.status,
        brand_name: ra.brandId?.name || null,
        brand_code: ra.brandId?.code || null,
        process_name: ra.processId?.name || null,
        process_code: ra.processId?.code || null
      }));

      return res.json({ success: true, month, schedules });
    } catch (error) {
      console.error('[GetMyRoster Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve your roster.' });
    }
  },

  getMyLeaves: async (req, res) => {
    try {
      const docs = await LeaveRequest.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
      const leaves = docs.map((l) => ({
        id: l._id.toString(),
        leave_type: l.leaveType,
        start_date: l.startDate,
        end_date: l.endDate,
        reason: l.reason,
        status: l.status,
        pod_lead_recommendation: l.podLeadRecommendation || null,
        review_notes: l.reviewNotes || l.approvalComments || null,
        created_at: l.createdAt
      }));
      return res.json({ success: true, leaves });
    } catch (error) {
      console.error('[GetMyLeaves Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve leave history.' });
    }
  },

  submitLeave: async (req, res) => {
    try {
      const userId = req.user.id;
      const leaveType = (req.body.leaveType || req.body.leave_type || '').toUpperCase();
      const startDate = (req.body.startDate || req.body.start_date || '').slice(0, 10);
      const endDate = (req.body.endDate || req.body.end_date || '').slice(0, 10);
      const reason = (req.body.reason || '').trim();

      if (!leaveType || !startDate || !endDate) {
        return res.status(400).json({
          success: false,
          message: 'Leave type, start date, and end date are required.'
        });
      }

      const validTypes = ['CASUAL', 'SICK', 'EARNED', 'UNPAID', 'COMP_OFF', 'MATERNITY', 'PATERNITY', 'BEREAVEMENT'];
      if (!validTypes.includes(leaveType)) {
        return res.status(400).json({
          success: false,
          message: `Invalid leave type. Must be one of: ${validTypes.join(', ')}`
        });
      }

      const diffDays = Math.max(
        1,
        Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1
      );

      const created = await LeaveRequest.create({
        userId,
        leaveType,
        startDate,
        endDate,
        durationDays: diffDays,
        reason: reason || 'Personal leave',
        status: 'PENDING'
      });

      await logAuditEvent(
        userId,
        'APPLY_LEAVE',
        'LEAVE',
        created._id.toString(),
        `User ${req.user.email} submitted ${leaveType} leave from ${startDate} to ${endDate}`
      );

      return res.status(201).json({
        success: true,
        message: 'Leave request submitted successfully.',
        leaveId: created._id.toString()
      });
    } catch (error) {
      console.error('[SubmitLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit leave request.' });
    }
  },

  getMyAvailability: async (req, res) => {
    try {
      const docs = await AvailabilityRestriction.find({ userId: req.user.id, isActive: true })
        .sort({ startDate: 1 })
        .lean();

      const records = docs.map((r) => ({
        id: r._id.toString(),
        date: r.startDate,
        status: r.restrictionType,
        shift_preference: 'ANY',
        notes: r.description
      }));

      return res.json({ success: true, records });
    } catch (error) {
      console.error('[GetMyAvailability Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve availability.' });
    }
  },

  updateAvailability: async (req, res) => {
    try {
      const userId = req.user.id;
      const { date, shiftPreference, notes } = req.body;
      if (!date) {
        return res.status(400).json({ success: false, message: 'Date is required.' });
      }

      await AvailabilityRestriction.findOneAndUpdate(
        { userId, startDate: date, restrictionType: 'TIME_RESTRICTION' },
        {
          $set: {
            endDate: date,
            description: notes || `Preference: ${shiftPreference || 'ANY'}`,
            isActive: true
          }
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      );

      return res.json({ success: true, message: 'Availability updated successfully.' });
    } catch (error) {
      console.error('[UpdateAvailability Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update availability.' });
    }
  }
};

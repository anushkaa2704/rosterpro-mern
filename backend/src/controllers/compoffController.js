import mongoose from 'mongoose';
import { User, PodMembership, CompOff } from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

function serializeCompOff(c) {
  return {
    id: c._id.toString(),
    entry_type: c.entryType,
    user_id: c.userId?.toString() || null,
    worked_date: c.workedDate,
    days_earned: c.daysEarned,
    brand_id: c.brandId?.toString() || null,
    compoff_earning_id: c.compOffEarningId?.toString() || null,
    requested_date: c.requestedDate,
    days_used: c.daysUsed,
    reason: c.reason || '',
    status: c.status,
    approved_by: c.approvedBy?.toString() || null,
    approval_comments: c.approvalComments || null,
    approved_at: c.approvedAt || null,
    expiry_date: c.expiryDate || null,
    created_at: c.createdAt
  };
}

export const compoffController = {
  getEmployeeBalance: async (req, res) => {
    try {
      const targetUserId = req.params?.userId || req.query?.userId || req.user.id;
      if (!isValidId(targetUserId)) return res.status(400).json({ success: false, message: 'Invalid user ID.' });

      if (req.user.role === 'EMPLOYEE' && String(req.user.id) !== String(targetUserId)) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only view your own comp-off balance.' });
      }
      if (req.user.role === 'POD_LEAD' && String(req.user.id) !== String(targetUserId)) {
        const member = await PodMembership.exists({ podId: req.user.podId, userId: targetUserId });
        if (!member) return res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your pod.' });
      }

      const [employee, docs] = await Promise.all([
        User.findById(targetUserId).select('name employeeId').lean(),
        CompOff.find({ userId: targetUserId }).sort({ createdAt: -1 }).lean()
      ]);
      if (!employee) return res.status(404).json({ success: false, message: 'Employee not found.' });

      const earnings = docs.filter((d) => d.entryType === 'EARNING').map(serializeCompOff);
      const usages = docs.filter((d) => d.entryType === 'USAGE').map(serializeCompOff);

      const totalEarned = earnings.filter((e) => e.status === 'APPROVED').reduce((s, e) => s + (e.days_earned || 0), 0);
      const totalUsed = usages.filter((u) => u.status === 'APPROVED').reduce((s, u) => s + (u.days_used || 0), 0);
      const pendingUsage = usages.filter((u) => u.status === 'PENDING').reduce((s, u) => s + (u.days_used || 0), 0);

      return res.json({
        success: true,
        employee: { id: employee._id.toString(), name: employee.name, employee_id: employee.employeeId || null },
        balance: {
          totalEarned,
          totalUsed,
          pendingUsage,
          availableBalance: Math.max(0, totalEarned - totalUsed - pendingUsage)
        },
        earnings,
        usages
      });
    } catch (error) {
      console.error('[compoffController.getEmployeeCompOffBalance Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve comp-off balance.' });
    }
  },

  requestEarning: async (req, res) => {
    try {
      const userId = req.user.role === 'ADMIN' && isValidId(req.body.userId) ? req.body.userId : req.user.id;
      const workedDate = req.body.worked_date || req.body.workedDate;
      const daysEarned = parseFloat(req.body.days_earned ?? req.body.daysEarned ?? 1) || 1;
      const reason = (req.body.reason || '').trim();
      const brandId = isValidId(req.body.brand_id || req.body.brandId) ? (req.body.brand_id || req.body.brandId) : null;

      if (!workedDate || !reason) {
        return res.status(400).json({ success: false, message: 'worked_date and reason are required.' });
      }

      const created = await CompOff.create({
        entryType: 'EARNING',
        userId,
        workedDate: workedDate.slice(0, 10),
        daysEarned,
        brandId,
        reason,
        status: 'PENDING'
      });

      await logAuditEvent(req.user.id, 'CREATE_COMPOFF', 'COMPOFF', created._id.toString(), `Requested comp-off earning for ${workedDate}`);
      return res.status(201).json({ success: true, message: 'Comp-off earning request submitted.', earning: serializeCompOff(created.toObject()) });
    } catch (error) {
      console.error('[compoffController.requestEarning Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit comp-off earning request.' });
    }
  },

  approveEarning: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });
      const doc = await CompOff.findOne({ _id: id, entryType: 'EARNING' });
      if (!doc) return res.status(404).json({ success: false, message: 'Comp-off earning record not found.' });

      doc.status = 'APPROVED';
      doc.approvedBy = req.user.id;
      doc.approvalComments = req.body.comments || null;
      doc.expiryDate = req.body.expiry_date || doc.expiryDate;
      doc.approvedAt = new Date();
      await doc.save();

      await logAuditEvent(req.user.id, 'APPROVE_COMPOFF', 'COMPOFF', id, `Approved comp-off earning #${id}`);
      return res.json({ success: true, message: 'Comp-off earning approved.', earning: serializeCompOff(doc.toObject()) });
    } catch (error) {
      console.error('[compoffController.approveEarning Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to approve comp-off earning.' });
    }
  },

  rejectEarning: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });
      const doc = await CompOff.findOne({ _id: id, entryType: 'EARNING' });
      if (!doc) return res.status(404).json({ success: false, message: 'Comp-off earning record not found.' });

      doc.status = 'REJECTED';
      doc.approvedBy = req.user.id;
      doc.approvalComments = req.body.comments || null;
      doc.approvedAt = new Date();
      await doc.save();

      await logAuditEvent(req.user.id, 'REJECT_COMPOFF', 'COMPOFF', id, `Rejected comp-off earning #${id}`);
      return res.json({ success: true, message: 'Comp-off earning rejected.', earning: serializeCompOff(doc.toObject()) });
    } catch (error) {
      console.error('[compoffController.rejectEarning Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to reject comp-off earning.' });
    }
  },

  requestUsage: async (req, res) => {
    try {
      const userId = req.user.role === 'ADMIN' && isValidId(req.body.userId) ? req.body.userId : req.user.id;
      const requestedDate = req.body.requested_date || req.body.requestedDate;
      const daysUsed = parseFloat(req.body.days_used ?? req.body.daysUsed ?? 1) || 1;
      const reason = (req.body.reason || '').trim();
      const earningId = isValidId(req.body.compoff_earning_id || req.body.compOffEarningId)
        ? (req.body.compoff_earning_id || req.body.compOffEarningId)
        : null;

      if (!requestedDate) return res.status(400).json({ success: false, message: 'requested_date is required.' });

      const created = await CompOff.create({
        entryType: 'USAGE',
        userId,
        compOffEarningId: earningId,
        requestedDate: requestedDate.slice(0, 10),
        daysUsed,
        reason,
        status: 'PENDING'
      });

      await logAuditEvent(req.user.id, 'CREATE_COMPOFF', 'COMPOFF', created._id.toString(), `Requested comp-off usage for ${requestedDate}`);
      return res.status(201).json({ success: true, message: 'Comp-off usage request submitted.', usage: serializeCompOff(created.toObject()) });
    } catch (error) {
      console.error('[compoffController.requestUsage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit comp-off usage request.' });
    }
  },

  approveUsage: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });
      const doc = await CompOff.findOne({ _id: id, entryType: 'USAGE' });
      if (!doc) return res.status(404).json({ success: false, message: 'Comp-off usage record not found.' });

      doc.status = 'APPROVED';
      doc.approvedBy = req.user.id;
      doc.approvalComments = req.body.comments || null;
      doc.approvedAt = new Date();
      await doc.save();

      await logAuditEvent(req.user.id, 'APPROVE_COMPOFF', 'COMPOFF', id, `Approved comp-off usage #${id}`);
      return res.json({ success: true, message: 'Comp-off usage approved.', usage: serializeCompOff(doc.toObject()) });
    } catch (error) {
      console.error('[compoffController.approveUsage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to approve comp-off usage.' });
    }
  },

  rejectUsage: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });
      const doc = await CompOff.findOne({ _id: id, entryType: 'USAGE' });
      if (!doc) return res.status(404).json({ success: false, message: 'Comp-off usage record not found.' });

      doc.status = 'REJECTED';
      doc.approvedBy = req.user.id;
      doc.approvalComments = req.body.comments || null;
      doc.approvedAt = new Date();
      await doc.save();

      await logAuditEvent(req.user.id, 'REJECT_COMPOFF', 'COMPOFF', id, `Rejected comp-off usage #${id}`);
      return res.json({ success: true, message: 'Comp-off usage rejected.', usage: serializeCompOff(doc.toObject()) });
    } catch (error) {
      console.error('[compoffController.rejectUsage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to reject comp-off usage.' });
    }
  },

  cancelUsage: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });
      const doc = await CompOff.findOne({ _id: id, entryType: 'USAGE' });
      if (!doc) return res.status(404).json({ success: false, message: 'Comp-off usage record not found.' });

      if (req.user.role !== 'ADMIN' && String(doc.userId) !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Forbidden.' });
      }
      doc.status = 'CANCELLED';
      await doc.save();

      await logAuditEvent(req.user.id, 'CANCEL_COMPOFF', 'COMPOFF', id, `Cancelled comp-off usage #${id}`);
      return res.json({ success: true, message: 'Comp-off usage cancelled.' });
    } catch (error) {
      console.error('[compoffController.cancelUsage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to cancel comp-off usage.' });
    }
  }
};

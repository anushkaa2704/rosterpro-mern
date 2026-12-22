import mongoose from 'mongoose';
import { User, PodMembership, WeeklyOff, DAY_NAMES } from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

function serializeWeeklyOff(w) {
  return {
    id: w._id.toString(),
    user_id: w.userId.toString(),
    off_type: w.offType,
    day_of_week: w.dayOfWeek,
    day_name: w.dayName,
    pattern: w.pattern,
    effective_from: w.effectiveFrom,
    effective_to: w.effectiveTo,
    is_active: Boolean(w.isActive),
    notes: w.notes || '',
    created_at: w.createdAt
  };
}

export const weeklyOffController = {
  getEmployeeWeeklyOffs: async (req, res) => {
    try {
      const targetUserId = req.params.employeeId;
      if (!isValidId(targetUserId)) {
        return res.status(400).json({ success: false, message: 'Invalid employee ID specified.' });
      }
      if (req.user.role === 'EMPLOYEE' && String(req.user.id) !== String(targetUserId)) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only view your own weekly off schedule.' });
      }
      if (req.user.role === 'POD_LEAD' && String(req.user.id) !== String(targetUserId)) {
        const podMember = await PodMembership.exists({ podId: req.user.podId, userId: targetUserId });
        if (!podMember) return res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your assigned pod.' });
      }

      const employee = await User.findById(targetUserId).select('name employeeId').lean();
      if (!employee) return res.status(404).json({ success: false, message: 'Employee not found.' });

      const docs = await WeeklyOff.find({ userId: targetUserId }).sort({ isActive: -1, effectiveFrom: -1 }).lean();
      return res.json({
        success: true,
        employee: { id: employee._id.toString(), name: employee.name, employee_id: employee.employeeId || null },
        weeklyOffs: docs.map(serializeWeeklyOff)
      });
    } catch (error) {
      console.error('[weeklyOffController.getEmployeeWeeklyOffs Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve weekly off configuration.' });
    }
  },

  configureWeeklyOff: async (req, res) => {
    try {
      const targetUserId = req.params.employeeId;
      if (!isValidId(targetUserId)) return res.status(400).json({ success: false, message: 'Invalid employee ID.' });

      const employee = await User.findById(targetUserId).select('name isActive').lean();
      if (!employee) return res.status(404).json({ success: false, message: 'Employee not found.' });
      if (!employee.isActive) return res.status(400).json({ success: false, message: 'Cannot configure weekly off for an inactive employee.' });

      const { off_type = 'FIXED', day_of_week, pattern = null, effective_from = new Date().toISOString().slice(0, 10), effective_to = null, notes = '', replace_existing = false } = req.body;
      const dow = day_of_week !== undefined && day_of_week !== null && day_of_week !== '' ? parseInt(day_of_week, 10) : null;
      const dayName = dow !== null && dow >= 0 && dow <= 6 ? DAY_NAMES[dow] : null;

      if (replace_existing) {
        await WeeklyOff.updateMany({ userId: targetUserId }, { $set: { isActive: false } });
      }

      const created = await WeeklyOff.create({
        userId: targetUserId,
        offType: off_type,
        dayOfWeek: dow,
        dayName,
        pattern: pattern ? pattern.trim() : null,
        effectiveFrom: effective_from,
        effectiveTo: effective_to || null,
        isActive: true,
        notes: notes ? notes.trim() : ''
      });

      await logAuditEvent(req.user.id, 'CONFIGURE_WEEKLY_OFF', 'WEEKLY_OFF', created._id.toString(), `Configured ${off_type} weekly off for ${employee.name}`);
      return res.status(201).json({
        success: true,
        message: `Weekly off configured successfully for ${employee.name}.`,
        weeklyOff: serializeWeeklyOff(created.toObject())
      });
    } catch (error) {
      console.error('[weeklyOffController.configureWeeklyOff Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to configure weekly off.' });
    }
  },

  updateWeeklyOff: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID specified.' });
      const doc = await WeeklyOff.findById(id);
      if (!doc) return res.status(404).json({ success: false, message: 'Weekly off record not found.' });

      const { off_type, day_of_week, pattern, effective_from, effective_to, is_active, notes } = req.body;
      if (off_type !== undefined) doc.offType = off_type;
      if (day_of_week !== undefined) {
        const dow = day_of_week !== null && day_of_week !== '' ? parseInt(day_of_week, 10) : null;
        doc.dayOfWeek = dow;
        doc.dayName = dow !== null ? DAY_NAMES[dow] : null;
      }
      if (pattern !== undefined) doc.pattern = pattern ? pattern.trim() : null;
      if (effective_from !== undefined) doc.effectiveFrom = effective_from;
      if (effective_to !== undefined) doc.effectiveTo = effective_to;
      if (is_active !== undefined) doc.isActive = Boolean(is_active);
      if (notes !== undefined) doc.notes = notes ? notes.trim() : '';
      await doc.save();

      await logAuditEvent(req.user.id, 'UPDATE_WEEKLY_OFF', 'WEEKLY_OFF', id, `Updated weekly off record #${id}`);
      return res.json({ success: true, message: 'Weekly off record updated successfully.' });
    } catch (error) {
      console.error('[weeklyOffController.updateWeeklyOff Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update weekly off record.' });
    }
  },

  deleteWeeklyOff: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID specified.' });
      const deleted = await WeeklyOff.findByIdAndDelete(id);
      if (!deleted) return res.status(404).json({ success: false, message: 'Weekly off record not found.' });

      await logAuditEvent(req.user.id, 'DELETE_WEEKLY_OFF', 'WEEKLY_OFF', id, `Deleted weekly off record #${id}`);
      return res.json({ success: true, message: 'Weekly off record removed successfully.' });
    } catch (error) {
      console.error('[weeklyOffController.deleteWeeklyOff Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to remove weekly off record.' });
    }
  }
};

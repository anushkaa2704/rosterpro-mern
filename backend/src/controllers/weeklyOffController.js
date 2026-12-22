import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

export const weeklyOffController = {
  /**
   * Get Weekly Off Configurations for an Employee
   * RBAC: Admin, Pod Lead (within pod), Employee (self)
   */
  getEmployeeWeeklyOffs: (req, res) => {
    try {
      const targetUserId = parseInt(req.params.employeeId, 10);
      if (!targetUserId) {
        return res.status(400).json({ success: false, message: 'Invalid employee ID specified.' });
      }

      // RBAC check
      if (req.user.role === 'EMPLOYEE' && req.user.id !== targetUserId) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only view your own weekly off schedule.' });
      }
      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, targetUserId]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your assigned pod.' });
        }
      }

      const employee = query.get('SELECT id, name, employee_id FROM users WHERE id = ?', [targetUserId]);
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      const weeklyOffs = query.all(`
        SELECT 
          ewo.id,
          ewo.user_id,
          ewo.off_type,
          ewo.day_of_week,
          ewo.day_name,
          ewo.pattern,
          ewo.effective_from,
          ewo.effective_to,
          ewo.is_active,
          ewo.notes,
          ewo.created_at
        FROM employee_weekly_offs ewo
        WHERE ewo.user_id = ?
        ORDER BY ewo.is_active DESC, ewo.effective_from DESC
      `, [targetUserId]).map(w => ({
        ...w,
        is_active: Boolean(w.is_active)
      }));

      return res.json({
        success: true,
        employee,
        weeklyOffs
      });
    } catch (error) {
      console.error('[weeklyOffController.getEmployeeWeeklyOffs Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve weekly off configuration.' });
    }
  },

  /**
   * Configure Weekly Off for Employee
   * Admin only
   */
  configureWeeklyOff: (req, res) => {
    try {
      const targetUserId = parseInt(req.params.employeeId, 10);
      if (!targetUserId) {
        return res.status(400).json({ success: false, message: 'Invalid employee ID specified.' });
      }

      const employee = query.get('SELECT id, name, employee_id, is_active FROM users WHERE id = ?', [targetUserId]);
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }
      if (!employee.is_active) {
        return res.status(400).json({ success: false, message: 'Cannot configure weekly off for an inactive employee.' });
      }

      const {
        off_type = 'FIXED',
        day_of_week,
        pattern = null,
        effective_from = new Date().toISOString().slice(0, 10),
        effective_to = null,
        notes = '',
        replace_existing = false
      } = req.body;

      let dow = day_of_week !== undefined && day_of_week !== null && day_of_week !== '' ? parseInt(day_of_week, 10) : null;
      let dayName = null;

      if (['FIXED', 'MULTIPLE_FIXED'].includes(off_type)) {
        if (dow === null || isNaN(dow) || dow < 0 || dow > 6) {
          return res.status(400).json({ success: false, message: 'Please specify a valid day_of_week (0=Sunday to 6=Saturday).' });
        }
        dayName = DAY_NAMES[dow];
      } else if (off_type === 'ROTATIONAL') {
        if (!pattern || !pattern.trim()) {
          return res.status(400).json({ success: false, message: 'Please specify a rotation pattern or cycle definition.' });
        }
      }

      if (effective_to && new Date(effective_from) > new Date(effective_to)) {
        return res.status(400).json({ success: false, message: 'Effective from date cannot be after effective to date.' });
      }

      // Optionally deactivate existing configurations if replacing
      if (replace_existing) {
        query.run('UPDATE employee_weekly_offs SET is_active = 0 WHERE user_id = ?', [targetUserId]);
      }

      const result = query.run(`
        INSERT INTO employee_weekly_offs (
          user_id, off_type, day_of_week, day_name, pattern, effective_from, effective_to, is_active, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      `, [
        targetUserId,
        off_type,
        dow,
        dayName,
        pattern ? pattern.trim() : null,
        effective_from,
        effective_to || null,
        notes ? notes.trim() : ''
      ]);

      const created = query.get('SELECT * FROM employee_weekly_offs WHERE id = ?', [result.lastInsertRowid]);

      logAuditEvent(
        req.user.id,
        'CONFIGURE_WEEKLY_OFF',
        `Configured ${off_type} weekly off (${dayName || pattern}) for ${employee.name}`
      );

      return res.status(201).json({
        success: true,
        message: `Weekly off configured successfully for ${employee.name}.`,
        weeklyOff: {
          ...created,
          is_active: Boolean(created.is_active)
        }
      });
    } catch (error) {
      console.error('[weeklyOffController.configureWeeklyOff Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to configure weekly off.' });
    }
  },

  /**
   * Update Weekly Off Schedule
   * Admin only
   */
  updateWeeklyOff: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (!id) {
        return res.status(400).json({ success: false, message: 'Invalid ID specified.' });
      }

      const existing = query.get('SELECT * FROM employee_weekly_offs WHERE id = ?', [id]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Weekly off record not found.' });
      }

      const {
        off_type,
        day_of_week,
        pattern,
        effective_from,
        effective_to,
        is_active,
        notes
      } = req.body;

      const finalType = off_type || existing.off_type;
      let finalDow = day_of_week !== undefined ? (day_of_week !== null && day_of_week !== '' ? parseInt(day_of_week, 10) : null) : existing.day_of_week;
      let finalDayName = finalDow !== null ? DAY_NAMES[finalDow] : null;

      const finalFrom = effective_from || existing.effective_from;
      const finalTo = effective_to !== undefined ? effective_to : existing.effective_to;

      if (finalFrom && finalTo && new Date(finalFrom) > new Date(finalTo)) {
        return res.status(400).json({ success: false, message: 'Effective from date cannot be after effective to date.' });
      }

      const finalActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;

      query.run(`
        UPDATE employee_weekly_offs
        SET off_type = ?, day_of_week = ?, day_name = ?, pattern = ?, effective_from = ?, effective_to = ?, is_active = ?, notes = ?
        WHERE id = ?
      `, [
        finalType,
        finalDow,
        finalDayName,
        pattern !== undefined ? (pattern ? pattern.trim() : null) : existing.pattern,
        finalFrom,
        finalTo,
        finalActive,
        notes !== undefined ? (notes ? notes.trim() : '') : existing.notes,
        id
      ]);

      logAuditEvent(req.user.id, 'UPDATE_WEEKLY_OFF', `Updated weekly off record #${id}`);

      return res.json({
        success: true,
        message: 'Weekly off record updated successfully.'
      });
    } catch (error) {
      console.error('[weeklyOffController.updateWeeklyOff Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update weekly off record.' });
    }
  },

  /**
   * Delete / Deactivate Weekly Off
   * Admin only
   */
  deleteWeeklyOff: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (!id) {
        return res.status(400).json({ success: false, message: 'Invalid ID specified.' });
      }

      const existing = query.get('SELECT * FROM employee_weekly_offs WHERE id = ?', [id]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Weekly off record not found.' });
      }

      query.run('DELETE FROM employee_weekly_offs WHERE id = ?', [id]);

      logAuditEvent(req.user.id, 'DELETE_WEEKLY_OFF', `Deleted weekly off record #${id}`);

      return res.json({
        success: true,
        message: 'Weekly off record removed successfully.'
      });
    } catch (error) {
      console.error('[weeklyOffController.deleteWeeklyOff Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to remove weekly off record.' });
    }
  }
};


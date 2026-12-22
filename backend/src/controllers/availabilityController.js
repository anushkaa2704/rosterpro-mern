import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

/**
 * Helper to compute availability for an employee on a single target date
 * Returns: { status, details, hasPendingLeave, pendingLeave }
 */
export function computeEmployeeAvailability(userId, dateStr) {
  const user = query.get('SELECT id, name, is_active FROM users WHERE id = ?', [userId]);
  if (!user || !user.is_active) {
    return {
      status: 'UNAVAILABLE',
      category: 'INACTIVE',
      reason: 'Employee account is inactive or not found.',
      hasPendingLeave: false,
      pendingLeave: null
    };
  }

  // 1. Check Approved Leave covering dateStr
  const approvedLeave = query.get(`
    SELECT lr.id, lr.leave_type, lp.name as leave_name, lr.is_half_day, lr.half_day_period
    FROM leave_requests lr
    LEFT JOIN leave_policies lp ON lp.leave_type = lr.leave_type
    WHERE lr.user_id = ?
      AND lr.status = 'APPROVED'
      AND lr.start_date <= ?
      AND lr.end_date >= ?
  `, [userId, dateStr, dateStr]);

  if (approvedLeave) {
    return {
      status: 'APPROVED_LEAVE',
      category: 'LEAVE',
      reason: approvedLeave.is_half_day 
        ? `Approved Half-Day Leave (${approvedLeave.leave_name} - ${approvedLeave.half_day_period})` 
        : `Approved Leave (${approvedLeave.leave_name})`,
      leaveDetails: approvedLeave,
      hasPendingLeave: false,
      pendingLeave: null
    };
  }

  // 2. Check Approved Comp-Off usage covering dateStr
  const approvedCompOff = query.get(`
    SELECT cu.id, cu.days_used, cu.reason
    FROM compoff_usages cu
    WHERE cu.user_id = ?
      AND cu.status = 'APPROVED'
      AND cu.requested_date = ?
  `, [userId, dateStr]);

  if (approvedCompOff) {
    return {
      status: 'COMP_OFF',
      category: 'COMP_OFF',
      reason: `Compensatory Off (${approvedCompOff.days_used} day)`,
      compOffDetails: approvedCompOff,
      hasPendingLeave: false,
      pendingLeave: null
    };
  }

  // 3. Check Pending Leave (flagged separately - does NOT automatically mark unavailable)
  const pendingLeave = query.get(`
    SELECT lr.id, lr.leave_type, lp.name as leave_name, lr.is_half_day, lr.half_day_period
    FROM leave_requests lr
    LEFT JOIN leave_policies lp ON lp.leave_type = lr.leave_type
    WHERE lr.user_id = ?
      AND lr.status = 'PENDING'
      AND lr.start_date <= ?
      AND lr.end_date >= ?
  `, [userId, dateStr, dateStr]);

  // 4. Check Weekly Off configuration
  const targetDate = new Date(dateStr + 'T00:00:00Z');
  const dow = targetDate.getUTCDay(); // 0=Sunday .. 6=Saturday

  const weeklyOffs = query.all(`
    SELECT id, off_type, day_of_week, day_name, pattern
    FROM employee_weekly_offs
    WHERE user_id = ?
      AND is_active = 1
      AND effective_from <= ?
      AND (effective_to IS NULL OR effective_to >= ?)
  `, [userId, dateStr, dateStr]);

  let isWeeklyOff = false;
  let weeklyOffReason = '';

  for (const w of weeklyOffs) {
    if (['FIXED', 'MULTIPLE_FIXED'].includes(w.off_type)) {
      if (w.day_of_week === dow) {
        isWeeklyOff = true;
        weeklyOffReason = `Weekly Off (${w.day_name || DAY_NAMES[dow]})`;
        break;
      }
    } else if (w.off_type === 'ROTATIONAL') {
      // Rotational pattern check
      if (w.day_of_week === dow) {
        isWeeklyOff = true;
        weeklyOffReason = `Rotational Weekly Off (${w.pattern || 'Pattern Cycle'})`;
        break;
      }
    }
  }

  if (isWeeklyOff) {
    return {
      status: 'WEEKLY_OFF',
      category: 'WEEKLY_OFF',
      reason: weeklyOffReason,
      hasPendingLeave: Boolean(pendingLeave),
      pendingLeave: pendingLeave || null
    };
  }

  // 5. Check Availability Restrictions
  const restriction = query.get(`
    SELECT id, restriction_type, description, start_time, end_time
    FROM availability_restrictions
    WHERE user_id = ?
      AND is_active = 1
      AND start_date <= ?
      AND end_date >= ?
  `, [userId, dateStr, dateStr]);

  if (restriction) {
    const isFullBlock = restriction.restriction_type === 'UNAVAILABLE';
    return {
      status: isFullBlock ? 'UNAVAILABLE' : 'RESTRICTED',
      category: isFullBlock ? 'UNAVAILABLE' : 'RESTRICTED',
      reason: restriction.description || `Restriction: ${restriction.restriction_type}`,
      restrictionDetails: restriction,
      hasPendingLeave: Boolean(pendingLeave),
      pendingLeave: pendingLeave || null
    };
  }

  // 6. Otherwise: AVAILABLE
  return {
    status: 'AVAILABLE',
    category: 'AVAILABLE',
    reason: 'Available for scheduling',
    hasPendingLeave: Boolean(pendingLeave),
    pendingLeave: pendingLeave || null
  };
}

export const availabilityController = {
  /**
   * Get availability for all or filtered employees on a specific date
   */
  getDateAvailability: (req, res) => {
    try {
      const dateStr = req.query.date || new Date().toISOString().slice(0, 10);
      const { podId, brandId } = req.query;

      let employeesQuery = `
        SELECT DISTINCT u.id, u.name, u.employee_id, u.email, r.name as role, p.id as pod_id, p.name as pod_name
        FROM users u
        JOIN roles r ON r.id = u.role_id
        LEFT JOIN pod_memberships pm ON pm.user_id = u.id
        LEFT JOIN pods p ON p.id = pm.pod_id
        WHERE u.is_active = 1
      `;
      let params = [];

      // RBAC scoping
      if (req.user.role === 'EMPLOYEE') {
        employeesQuery += ' AND u.id = ?';
        params.push(req.user.id);
      } else if (req.user.role === 'POD_LEAD') {
        employeesQuery += ' AND (u.id = ? OR p.id = ?)';
        params.push(req.user.id, req.user.podId);
      } else if (req.user.role === 'ADMIN') {
        if (podId) {
          employeesQuery += ' AND p.id = ?';
          params.push(parseInt(podId, 10));
        }
      }

      if (brandId) {
        employeesQuery += `
          AND u.id IN (
            SELECT user_id FROM employee_assignments 
            WHERE brand_id = ? AND status = 'ACTIVE'
          )
        `;
        params.push(parseInt(brandId, 10));
      }

      employeesQuery += ' ORDER BY u.name ASC';
      const employees = query.all(employeesQuery, params);

      const results = employees.map(emp => {
        const avail = computeEmployeeAvailability(emp.id, dateStr);
        return {
          employee: emp,
          date: dateStr,
          ...avail
        };
      });

      return res.json({
        success: true,
        date: dateStr,
        count: results.length,
        availability: results
      });
    } catch (error) {
      console.error('[availabilityController.getDateAvailability Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve date availability.' });
    }
  },

  /**
   * Get month availability calendar for a single employee
   */
  getEmployeeMonthAvailability: (req, res) => {
    try {
      const targetUserId = parseInt(req.params.userId, 10);
      const year = parseInt(req.query.year, 10) || new Date().getFullYear();
      const month = parseInt(req.query.month, 10) || (new Date().getMonth() + 1);

      // RBAC scoping
      if (req.user.role === 'EMPLOYEE' && req.user.id !== targetUserId) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only view your own availability.' });
      }
      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, targetUserId]);
        if (!podMember && req.user.id !== targetUserId) {
          return res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your assigned pod.' });
        }
      }

      const employee = query.get('SELECT id, name, employee_id FROM users WHERE id = ?', [targetUserId]);
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      // Generate all days in month
      const daysInMonth = new Date(year, month, 0).getDate();
      const days = [];

      for (let d = 1; d <= daysInMonth; d++) {
        const dayStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const avail = computeEmployeeAvailability(targetUserId, dayStr);
        days.push({
          date: dayStr,
          dayNumber: d,
          ...avail
        });
      }

      return res.json({
        success: true,
        employee,
        year,
        month,
        days
      });
    } catch (error) {
      console.error('[availabilityController.getEmployeeMonthAvailability Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve monthly availability.' });
    }
  },

  /**
   * Get availability matrix for team / pod / organization (employees x days)
   */
  getAvailabilityMatrix: (req, res) => {
    try {
      const year = parseInt(req.query.year, 10) || new Date().getFullYear();
      const month = parseInt(req.query.month, 10) || (new Date().getMonth() + 1);
      const { podId, brandId } = req.query;

      let employeesQuery = `
        SELECT DISTINCT u.id, u.name, u.employee_id, p.id as pod_id, p.name as pod_name
        FROM users u
        LEFT JOIN pod_memberships pm ON pm.user_id = u.id
        LEFT JOIN pods p ON p.id = pm.pod_id
        WHERE u.is_active = 1
      `;
      let params = [];

      if (req.user.role === 'EMPLOYEE') {
        employeesQuery += ' AND u.id = ?';
        params.push(req.user.id);
      } else if (req.user.role === 'POD_LEAD') {
        employeesQuery += ' AND (u.id = ? OR p.id = ?)';
        params.push(req.user.id, req.user.podId);
      } else if (req.user.role === 'ADMIN') {
        if (podId) {
          employeesQuery += ' AND p.id = ?';
          params.push(parseInt(podId, 10));
        }
      }

      if (brandId) {
        employeesQuery += `
          AND u.id IN (
            SELECT user_id FROM employee_assignments 
            WHERE brand_id = ? AND status = 'ACTIVE'
          )
        `;
        params.push(parseInt(brandId, 10));
      }

      employeesQuery += ' ORDER BY p.name ASC, u.name ASC';
      const employees = query.all(employeesQuery, params);

      const daysInMonth = new Date(year, month, 0).getDate();
      const datesList = [];
      for (let d = 1; d <= daysInMonth; d++) {
        datesList.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      }

      const matrix = employees.map(emp => {
        const schedule = datesList.map(dt => {
          const avail = computeEmployeeAvailability(emp.id, dt);
          return {
            date: dt,
            status: avail.status,
            reason: avail.reason,
            hasPendingLeave: avail.hasPendingLeave
          };
        });

        return {
          employee: emp,
          schedule
        };
      });

      return res.json({
        success: true,
        year,
        month,
        totalDays: daysInMonth,
        employeesCount: matrix.length,
        matrix
      });
    } catch (error) {
      console.error('[availabilityController.getAvailabilityMatrix Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve availability matrix.' });
    }
  },

  /**
   * Coverage Impact Preview
   * Computes whether approving a leave request or proposed date range causes headcount to drop below min_staffing
   */
  previewCoverageImpact: (req, res) => {
    try {
      const { leaveId, userId, startDate, endDate } = req.body;

      let targetUserId = userId;
      let start = startDate;
      let end = endDate;

      if (leaveId) {
        const leave = query.get('SELECT * FROM leave_requests WHERE id = ?', [parseInt(leaveId, 10)]);
        if (!leave) {
          return res.status(404).json({ success: false, message: 'Leave request not found.' });
        }
        targetUserId = leave.user_id;
        start = leave.start_date;
        end = leave.end_date;
      }

      if (!targetUserId || !start || !end) {
        return res.status(400).json({ success: false, message: 'targetUserId, start_date, and end_date are required.' });
      }

      // Find active brand-process assignments for this employee
      const assignments = query.all(`
        SELECT 
          ea.brand_id,
          ea.process_id,
          b.name as brand_name,
          p.name as process_name,
          COALESCE(bp.min_staffing, 1) as min_staffing,
          COALESCE(bp.target_staffing, 2) as target_staffing
        FROM employee_assignments ea
        JOIN brands b ON b.id = ea.brand_id
        JOIN processes p ON p.id = ea.process_id
        LEFT JOIN brand_processes bp ON bp.brand_id = ea.brand_id AND bp.process_id = ea.process_id
        WHERE ea.user_id = ? AND ea.status = 'ACTIVE'
      `, [targetUserId]);

      if (assignments.length === 0) {
        return res.json({
          success: true,
          hasWarning: false,
          message: 'Employee is not actively assigned to any brand processes. No coverage deficit identified.',
          impactedDates: []
        });
      }

      // Generate date array
      const s = new Date(start);
      const e = new Date(end);
      const dates = [];
      let cur = new Date(s);
      while (cur <= e) {
        dates.push(cur.toISOString().slice(0, 10));
        cur.setDate(cur.getDate() + 1);
      }

      const impactedDates = [];
      let totalDeficits = 0;

      for (const dt of dates) {
        for (const assign of assignments) {
          // Find all active employees assigned to this brand-process
          const team = query.all(`
            SELECT DISTINCT u.id
            FROM users u
            JOIN employee_assignments ea ON ea.user_id = u.id
            WHERE ea.brand_id = ? AND ea.process_id = ? AND ea.status = 'ACTIVE' AND u.is_active = 1
          `, [assign.brand_id, assign.process_id]);

          // Count how many are available (excluding targetUserId who is requesting leave)
          let availableCount = 0;
          for (const member of team) {
            if (member.id === targetUserId) {
              // Assume employee is on leave
              continue;
            }
            const avail = computeEmployeeAvailability(member.id, dt);
            if (avail.status === 'AVAILABLE') {
              availableCount++;
            }
          }

          const minStaff = assign.min_staffing || 1;
          if (availableCount < minStaff) {
            totalDeficits++;
            impactedDates.push({
              date: dt,
              brandId: assign.brand_id,
              brandName: assign.brand_name,
              processId: assign.process_id,
              processName: assign.process_name,
              minStaffing: minStaff,
              availableHeadcount: availableCount,
              deficit: minStaff - availableCount,
              severity: availableCount === 0 ? 'CRITICAL' : 'WARNING',
              warningMessage: `Available headcount (${availableCount}) drops below required minimum staffing (${minStaff}) for ${assign.brand_name} - ${assign.process_name}.`
            });
          }
        }
      }

      return res.json({
        success: true,
        hasWarning: totalDeficits > 0,
        deficitsCount: totalDeficits,
        impactedDates
      });
    } catch (error) {
      console.error('[availabilityController.previewCoverageImpact Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to compute coverage impact preview.' });
    }
  },

  /**
   * Conflict checking endpoint
   */
  checkConflicts: (req, res) => {
    try {
      const { userId, date } = req.query;
      if (!userId || !date) {
        return res.status(400).json({ success: false, message: 'userId and date are required.' });
      }

      const avail = computeEmployeeAvailability(parseInt(userId, 10), date);
      const hasConflict = ['APPROVED_LEAVE', 'COMP_OFF', 'WEEKLY_OFF', 'UNAVAILABLE', 'RESTRICTED'].includes(avail.status);

      return res.json({
        success: true,
        date,
        hasConflict,
        availability: avail
      });
    } catch (error) {
      console.error('[availabilityController.checkConflicts Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to check conflicts.' });
    }
  },

  /**
   * Availability Restrictions CRUD
   */
  getRestrictions: (req, res) => {
    try {
      const targetUserId = req.query.userId ? parseInt(req.query.userId, 10) : null;
      let q = `
        SELECT ar.*, u.name as employee_name, u.employee_id
        FROM availability_restrictions ar
        JOIN users u ON u.id = ar.user_id
      `;
      let params = [];
      if (targetUserId) {
        q += ' WHERE ar.user_id = ?';
        params.push(targetUserId);
      }
      q += ' ORDER BY ar.start_date DESC';

      const restrictions = query.all(q, params).map(r => ({
        ...r,
        is_active: Boolean(r.is_active)
      }));

      return res.json({ success: true, restrictions });
    } catch (error) {
      console.error('[availabilityController.getRestrictions Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve restrictions.' });
    }
  },

  createRestriction: (req, res) => {
    try {
      const {
        userId,
        restriction_type,
        start_date,
        end_date,
        start_time,
        end_time,
        description
      } = req.body;

      if (!userId || !restriction_type || !start_date || !end_date) {
        return res.status(400).json({ success: false, message: 'userId, restriction_type, start_date, and end_date are required.' });
      }

      const result = query.run(`
        INSERT INTO availability_restrictions (
          user_id, restriction_type, start_date, end_date, start_time, end_time, description, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
      `, [
        parseInt(userId, 10),
        restriction_type,
        start_date,
        end_date,
        start_time || null,
        end_time || null,
        description ? description.trim() : ''
      ]);

      logAuditEvent(req.user.id, 'CREATE_RESTRICTION', `Created restriction for user #${userId}`);

      return res.status(201).json({
        success: true,
        message: 'Availability restriction added.',
        id: result.lastInsertRowid
      });
    } catch (error) {
      console.error('[availabilityController.createRestriction Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create restriction.' });
    }
  },

  deleteRestriction: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      query.run('DELETE FROM availability_restrictions WHERE id = ?', [id]);
      logAuditEvent(req.user.id, 'DELETE_RESTRICTION', `Deleted restriction #${id}`);
      return res.json({ success: true, message: 'Restriction deleted successfully.' });
    } catch (error) {
      console.error('[availabilityController.deleteRestriction Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to delete restriction.' });
    }
  }
};

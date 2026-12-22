import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

export const employeeController = {
  /**
   * Get Employee Personal Profile & Assignments
   */
  getProfile: (req, res) => {
    try {
      const userId = req.user.id;

      const profile = query.get(`
        SELECT 
          u.id, 
          u.employee_id,
          u.name, 
          u.email, 
          u.phone,
          u.designation,
          u.department,
          u.employment_type,
          u.status,
          u.joining_date,
          u.work_location,
          u.created_at,
          r.name AS role,
          p.id AS pod_id,
          p.name AS pod_name,
          p.code AS pod_code,
          lead.name AS pod_lead_name,
          lead.email AS pod_lead_email
        FROM users u
        JOIN roles r ON u.role_id = r.id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods p ON pm.pod_id = p.id
        LEFT JOIN users lead ON p.lead_id = lead.id
        WHERE u.id = ?
      `, [userId]);

      const assignments = query.all(`
        SELECT 
          ea.id,
          b.name AS brand_name,
          b.code AS brand_code,
          b.operating_calendar,
          p.name AS process_name,
          p.code AS process_code,
          ea.assignment_type,
          ea.is_primary
        FROM employee_assignments ea
        JOIN brands b ON ea.brand_id = b.id
        JOIN processes p ON ea.process_id = p.id
        WHERE ea.user_id = ?
      `, [userId]);

      return res.json({ success: true, profile, assignments });
    } catch (error) {
      console.error('[GetEmployeeProfile Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve profile.' });
    }
  },

  /**
   * Get Personal Monthly Roster
   */
  getMyRoster: (req, res) => {
    try {
      const userId = req.user.id;
      const month = req.query.month || '2026-11';

      // 1. Check published roster snapshot first
      let schedules = query.all(`
        SELECT 
          rs.id,
          rs.date,
          rs.shift_type,
          rs.status,
          b.name AS brand_name,
          b.code AS brand_code,
          pr.name AS process_name,
          pr.code AS process_code
        FROM roster_schedules rs
        JOIN brands b ON rs.brand_id = b.id
        JOIN processes pr ON rs.process_id = pr.id
        WHERE rs.user_id = ? AND rs.month = ?
        ORDER BY rs.date ASC
      `, [userId, month]);

      // 2. If not published yet, query active roster assignments for this employee
      if (schedules.length === 0) {
        schedules = query.all(`
          SELECT 
            ra.id,
            ra.date,
            ra.shift_type,
            ra.status,
            b.name AS brand_name,
            b.code AS brand_code,
            pr.name AS process_name,
            pr.code AS process_code
          FROM roster_assignments ra
          JOIN rosters r ON ra.roster_id = r.id
          JOIN roster_versions rv ON ra.roster_version_id = rv.id
          JOIN brands b ON ra.brand_id = b.id
          JOIN processes pr ON ra.process_id = pr.id
          WHERE ra.user_id = ? AND r.month = ? AND ra.status != 'CANCELLED'
          ORDER BY ra.date ASC
        `, [userId, month]);
      }

      return res.json({ success: true, month, schedules });
    } catch (error) {
      console.error('[GetMyRoster Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve your roster.' });
    }
  },

  /**
   * Get Personal Leave Requests History
   */
  getMyLeaves: (req, res) => {
    try {
      const userId = req.user.id;

      const leaves = query.all(`
        SELECT 
          id, 
          leave_type, 
          start_date, 
          end_date, 
          reason, 
          status, 
          pod_lead_recommendation, 
          review_notes, 
          created_at
        FROM leave_requests
        WHERE user_id = ?
        ORDER BY created_at DESC
      `, [userId]);

      return res.json({ success: true, leaves });
    } catch (error) {
      console.error('[GetMyLeaves Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve leave history.' });
    }
  },

  /**
   * Submit New Leave Request
   */
  submitLeave: (req, res) => {
    try {
      const userId = req.user.id;
      const leaveType = (req.body.leaveType || req.body.leave_type || '').toUpperCase();
      const startDate = req.body.startDate || req.body.start_date;
      const endDate = req.body.endDate || req.body.end_date;
      const reason = req.body.reason || '';

      if (!leaveType || !startDate || !endDate) {
        return res.status(400).json({ success: false, message: 'Leave type, start date, and end date are required.' });
      }

      const validTypes = ['CASUAL', 'SICK', 'EARNED', 'UNPAID', 'COMP_OFF', 'PLANNED', 'EMERGENCY'];
      if (!validTypes.includes(leaveType)) {
        return res.status(400).json({ success: false, message: `Invalid leave type. Must be one of: ${validTypes.join(', ')}` });
      }

      const result = query.run(`
        INSERT INTO leave_requests (user_id, leave_type, start_date, end_date, reason, status)
        VALUES (?, ?, ?, ?, ?, 'PENDING')
      `, [userId, leaveType, startDate, endDate, reason ? reason.trim() : '']);

      logAuditEvent(userId, 'SUBMIT_LEAVE', 'LEAVE_REQUESTS', result.lastInsertRowid, `User ${req.user.email} submitted ${leaveType} leave from ${startDate} to ${endDate}`);

      return res.status(201).json({
        success: true,
        message: 'Leave request submitted successfully.',
        leaveId: result.lastInsertRowid
      });
    } catch (error) {
      console.error('[SubmitLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit leave request.' });
    }
  },

  /**
   * Get Personal Availability Records
   */
  getMyAvailability: (req, res) => {
    try {
      const userId = req.user.id;

      const records = query.all(`
        SELECT id, date, status, shift_preference, notes
        FROM availability_records
        WHERE user_id = ?
        ORDER BY date ASC
      `, [userId]);

      return res.json({ success: true, records });
    } catch (error) {
      console.error('[GetMyAvailability Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve availability.' });
    }
  },

  /**
   * Update Availability Preference
   */
  updateAvailability: (req, res) => {
    try {
      const userId = req.user.id;
      const { date, shiftPreference, notes } = req.body;

      if (!date) {
        return res.status(400).json({ success: false, message: 'Date is required.' });
      }

      const existing = query.get('SELECT id FROM availability_records WHERE user_id = ? AND date = ?', [userId, date]);

      if (existing) {
        query.run(`
          UPDATE availability_records
          SET shift_preference = ?, notes = ?
          WHERE id = ?
        `, [shiftPreference || 'ANY', notes || '', existing.id]);
      } else {
        query.run(`
          INSERT INTO availability_records (user_id, date, status, shift_preference, notes)
          VALUES (?, ?, 'AVAILABLE', ?, ?)
        `, [userId, date, shiftPreference || 'ANY', notes || '']);
      }

      return res.json({ success: true, message: 'Availability updated successfully.' });
    } catch (error) {
      console.error('[UpdateAvailability Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update availability.' });
    }
  }
};


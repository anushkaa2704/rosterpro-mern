import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';
import { notificationService } from '../services/notificationService.js';

/**
 * Calculate duration in days between two YYYY-MM-DD date strings
 */
function calculateDays(startDateStr, endDateStr, isHalfDay = false) {
  if (isHalfDay) return 0.5;
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  const diffTime = end.getTime() - start.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(diffDays, 1);
}

export const leaveController = {
  /**
   * Get Leave Policies catalog
   * Public to authenticated users
   */
  getLeavePolicies: (req, res) => {
    try {
      const policies = query.all(`
        SELECT id, leave_type, name, annual_allowance, is_paid, carry_forward_max, requires_approval, description
        FROM leave_policies
        ORDER BY is_paid DESC, id ASC
      `).map(p => ({
        ...p,
        is_paid: Boolean(p.is_paid),
        requires_approval: Boolean(p.requires_approval)
      }));

      return res.json({ success: true, policies });
    } catch (error) {
      console.error('[leaveController.getLeavePolicies Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch leave policies.' });
    }
  },

  /**
   * Create or update a leave policy
   * Admin only
   */
  saveLeavePolicy: (req, res) => {
    try {
      const { id, leave_type, name, annual_allowance, is_paid, carry_forward_max, requires_approval, description } = req.body;

      if (!leave_type || !name || annual_allowance === undefined) {
        return res.status(400).json({ success: false, message: 'leave_type, name, and annual_allowance are required.' });
      }

      if (id) {
        query.run(`
          UPDATE leave_policies
          SET name = ?, annual_allowance = ?, is_paid = ?, carry_forward_max = ?, requires_approval = ?, description = ?
          WHERE id = ?
        `, [
          name.trim(),
          parseFloat(annual_allowance) || 0,
          is_paid ? 1 : 0,
          parseInt(carry_forward_max, 10) || 0,
          requires_approval ? 1 : 0,
          description ? description.trim() : '',
          id
        ]);
        logAuditEvent(req.user.id, 'UPDATE_LEAVE_POLICY', `Updated leave policy ${leave_type}`);
      } else {
        query.run(`
          INSERT INTO leave_policies (leave_type, name, annual_allowance, is_paid, carry_forward_max, requires_approval, description)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
          leave_type.trim().toUpperCase(),
          name.trim(),
          parseFloat(annual_allowance) || 0,
          is_paid ? 1 : 0,
          parseInt(carry_forward_max, 10) || 0,
          requires_approval ? 1 : 0,
          description ? description.trim() : ''
        ]);
        logAuditEvent(req.user.id, 'CREATE_LEAVE_POLICY', `Created leave policy ${leave_type}`);
      }

      return res.json({ success: true, message: 'Leave policy saved successfully.' });
    } catch (error) {
      console.error('[leaveController.saveLeavePolicy Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to save leave policy.' });
    }
  },

  /**
   * Get employee leave balances for a year
   * RBAC: Admin, Pod Lead (within pod), Employee (self)
   */
  getEmployeeBalances: (req, res) => {
    try {
      const targetUserId = parseInt(req.params?.userId || req.query?.userId || req.user.id, 10);
      const year = parseInt(req.query?.year, 10) || new Date().getFullYear();

      // RBAC scoping
      if (req.user.role === 'EMPLOYEE' && req.user.id !== targetUserId) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only view your own leave balances.' });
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

      const balances = query.all(`
        SELECT 
          elb.id,
          elb.user_id,
          elb.leave_type,
          lp.name as policy_name,
          lp.is_paid,
          elb.year,
          elb.allocated_days,
          elb.used_days,
          elb.pending_days,
          elb.remaining_days,
          elb.updated_at
        FROM employee_leave_balances elb
        LEFT JOIN leave_policies lp ON lp.leave_type = elb.leave_type
        WHERE elb.user_id = ? AND elb.year = ?
        ORDER BY elb.leave_type ASC
      `, [targetUserId, year]).map(b => ({
        ...b,
        is_paid: Boolean(b.is_paid)
      }));

      return res.json({
        success: true,
        employee,
        year,
        balances
      });
    } catch (error) {
      console.error('[leaveController.getEmployeeBalances Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve leave balances.' });
    }
  },

  /**
   * Get leave requests list with filters and RBAC
   */
  getLeaveRequests: (req, res) => {
    try {
      const {
        status,
        leave_type,
        userId,
        podId,
        start_date,
        end_date
      } = req.query;

      let whereConditions = [];
      let params = [];

      // RBAC Enforcements
      if (req.user.role === 'EMPLOYEE') {
        whereConditions.push('lr.user_id = ?');
        params.push(req.user.id);
      } else if (req.user.role === 'POD_LEAD') {
        // Can view pod members + self
        whereConditions.push(`(
          lr.user_id = ? OR 
          lr.user_id IN (SELECT user_id FROM pod_memberships WHERE pod_id = ?)
        )`);
        params.push(req.user.id, req.user.podId);
      } else if (req.user.role === 'ADMIN') {
        if (userId) {
          whereConditions.push('lr.user_id = ?');
          params.push(parseInt(userId, 10));
        }
        if (podId) {
          whereConditions.push('lr.user_id IN (SELECT user_id FROM pod_memberships WHERE pod_id = ?)');
          params.push(parseInt(podId, 10));
        }
      }

      if (status) {
        whereConditions.push('lr.status = ?');
        params.push(status.toUpperCase());
      }

      if (leave_type) {
        whereConditions.push('lr.leave_type = ?');
        params.push(leave_type.toUpperCase());
      }

      if (start_date) {
        whereConditions.push('lr.end_date >= ?');
        params.push(start_date);
      }

      if (end_date) {
        whereConditions.push('lr.start_date <= ?');
        params.push(end_date);
      }

      const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

      const leaves = query.all(`
        SELECT 
          lr.id,
          lr.user_id,
          u.name as employee_name,
          u.employee_id,
          p.id as pod_id,
          p.name as pod_name,
          lr.leave_type,
          lp.name as leave_type_name,
          lp.is_paid,
          lr.start_date,
          lr.end_date,
          lr.duration_days,
          lr.is_half_day,
          lr.half_day_period,
          lr.reason,
          lr.status,
          lr.approver_id,
          approver.name as approver_name,
          lr.approval_comments,
          lr.reviewed_at,
          lr.cancelled_at,
          lr.created_at
        FROM leave_requests lr
        JOIN users u ON u.id = lr.user_id
        LEFT JOIN pod_memberships pm ON pm.user_id = u.id
        LEFT JOIN pods p ON p.id = pm.pod_id
        LEFT JOIN leave_policies lp ON lp.leave_type = lr.leave_type
        LEFT JOIN users approver ON approver.id = lr.approver_id
        ${whereClause}
        ORDER BY lr.created_at DESC
      `, params).map(l => ({
        ...l,
        is_paid: Boolean(l.is_paid),
        is_half_day: Boolean(l.is_half_day)
      }));

      return res.json({ success: true, leaves });
    } catch (error) {
      console.error('[leaveController.getLeaveRequests Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch leave requests.' });
    }
  },

  /**
   * Apply for leave
   * Any authenticated user for themselves (or Admin on behalf of employee)
   */
  applyLeave: (req, res) => {
    try {
      const targetUserId = (req.body.userId && req.user.role === 'ADMIN') ? parseInt(req.body.userId, 10) : req.user.id;
      const leave_type = (req.body.leave_type || req.body.leaveType || '').toUpperCase();
      const start_date = req.body.start_date || req.body.startDate;
      const end_date = req.body.end_date || req.body.endDate;
      const is_half_day = req.body.is_half_day || req.body.isHalfDay || false;
      const half_day_period = req.body.half_day_period || req.body.halfDayPeriod || null;
      const reason = req.body.reason || '';

      if (!leave_type || !start_date || !end_date) {
        return res.status(400).json({ success: false, message: 'Leave type, start date, and end date are required.' });
      }

      if (new Date(start_date) > new Date(end_date)) {
        return res.status(400).json({ success: false, message: 'Start date cannot be after end date.' });
      }

      if (is_half_day && start_date !== end_date) {
        return res.status(400).json({ success: false, message: 'Half-day leave must start and end on the exact same date.' });
      }

      if (is_half_day && !['FIRST_HALF', 'SECOND_HALF'].includes(half_day_period)) {
        return res.status(400).json({ success: false, message: 'Please select a half-day period: FIRST_HALF or SECOND_HALF.' });
      }

      const user = query.get('SELECT id, name, is_active FROM users WHERE id = ?', [targetUserId]);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }
      if (!user.is_active) {
        return res.status(400).json({ success: false, message: 'Cannot apply leave for an inactive employee.' });
      }

      // Check policy
      const policy = query.get('SELECT * FROM leave_policies WHERE leave_type = ?', [leave_type.toUpperCase()]);
      if (!policy) {
        return res.status(400).json({ success: false, message: `Invalid leave type: ${leave_type}` });
      }

      const duration = calculateDays(start_date, end_date, is_half_day);
      const leaveYear = new Date(start_date).getFullYear();

      // Check Overlapping leaves (PENDING or APPROVED)
      const overlap = query.get(`
        SELECT id, start_date, end_date, status, leave_type
        FROM leave_requests
        WHERE user_id = ?
          AND status IN ('PENDING', 'APPROVED')
          AND start_date <= ?
          AND end_date >= ?
      `, [targetUserId, end_date, start_date]);

      if (overlap) {
        return res.status(400).json({
          success: false,
          message: `Cannot apply leave: You already have a ${overlap.status} ${overlap.leave_type} request overlapping (${overlap.start_date} to ${overlap.end_date}).`
        });
      }

      // Check balance if paid leave policy
      if (policy.is_paid && leave_type.toUpperCase() !== 'UNPAID') {
        let balance = query.get(`
          SELECT * FROM employee_leave_balances
          WHERE user_id = ? AND leave_type = ? AND year = ?
        `, [targetUserId, leave_type.toUpperCase(), leaveYear]);

        // If no record exists for current year, initialize it
        if (!balance) {
          query.run(`
            INSERT INTO employee_leave_balances (user_id, leave_type, year, allocated_days, used_days, pending_days, remaining_days)
            VALUES (?, ?, ?, ?, 0, 0, ?)
          `, [targetUserId, leave_type.toUpperCase(), leaveYear, policy.annual_allowance, policy.annual_allowance]);

          balance = query.get(`
            SELECT * FROM employee_leave_balances
            WHERE user_id = ? AND leave_type = ? AND year = ?
          `, [targetUserId, leave_type.toUpperCase(), leaveYear]);
        }

        if (balance.remaining_days < duration) {
          return res.status(400).json({
            success: false,
            message: `Insufficient leave balance for ${policy.name}. Remaining: ${balance.remaining_days} days, Requested: ${duration} days.`
          });
        }

        // Increment pending days
        query.run(`
          UPDATE employee_leave_balances
          SET pending_days = pending_days + ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [duration, balance.id]);
      }

      // Insert leave request
      const result = query.run(`
        INSERT INTO leave_requests (
          user_id, leave_type, start_date, end_date, duration_days,
          is_half_day, half_day_period, reason, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
      `, [
        targetUserId,
        leave_type.toUpperCase(),
        start_date,
        end_date,
        duration,
        is_half_day ? 1 : 0,
        is_half_day ? half_day_period : null,
        reason ? reason.trim() : ''
      ]);

      const inserted = query.get('SELECT * FROM leave_requests WHERE id = ?', [result.lastInsertRowid]);

      logAuditEvent(
        req.user.id,
        'APPLY_LEAVE',
        `Applied for ${duration} days of ${leave_type} (${start_date} to ${end_date}) for ${user.name}`
      );

      return res.status(201).json({
        success: true,
        message: 'Leave request submitted successfully.',
        leave: {
          ...inserted,
          is_half_day: Boolean(inserted.is_half_day)
        }
      });
    } catch (error) {
      console.error('[leaveController.applyLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit leave request.' });
    }
  },

  /**
   * Cancel Leave Request
   * Employee can cancel their own PENDING request.
   * Admin can cancel PENDING or APPROVED requests (restores balances).
   */
  cancelLeave: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const leave = query.get('SELECT * FROM leave_requests WHERE id = ?', [id]);

      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }

      if (['CANCELLED', 'REJECTED'].includes(leave.status)) {
        return res.status(400).json({ success: false, message: `Cannot cancel a leave that is already ${leave.status}.` });
      }

      // Check RBAC permissions
      const isOwner = req.user.id === leave.user_id;
      const isAdmin = req.user.role === 'ADMIN';

      if (!isOwner && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Forbidden. You do not have permission to cancel this leave.' });
      }

      // Employees cannot cancel already APPROVED leaves directly (requires Admin)
      if (leave.status === 'APPROVED' && !isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Approved leaves can only be cancelled by an Administrator to ensure roster integrity.'
        });
      }

      const leaveYear = new Date(leave.start_date).getFullYear();

      // Balance adjustment based on prior status
      if (leave.status === 'PENDING') {
        // Decrement pending_days
        query.run(`
          UPDATE employee_leave_balances
          SET pending_days = MAX(0, pending_days - ?), updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ? AND leave_type = ? AND year = ?
        `, [leave.duration_days, leave.user_id, leave.leave_type, leaveYear]);
      } else if (leave.status === 'APPROVED') {
        // Restores remaining_days, decrements used_days
        query.run(`
          UPDATE employee_leave_balances
          SET used_days = MAX(0, used_days - ?),
              remaining_days = remaining_days + ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ? AND leave_type = ? AND year = ?
        `, [leave.duration_days, leave.duration_days, leave.user_id, leave.leave_type, leaveYear]);
      }

      query.run(`
        UPDATE leave_requests
        SET status = 'CANCELLED', cancelled_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [id]);

      logAuditEvent(req.user.id, 'CANCEL_LEAVE', `Cancelled leave request #${id} (${leave.status} -> CANCELLED)`);

      return res.json({
        success: true,
        message: 'Leave request cancelled successfully.'
      });
    } catch (error) {
      console.error('[leaveController.cancelLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to cancel leave request.' });
    }
  },

  /**
   * Approve Leave Request
   * RBAC: Admin (organization-wide) or Pod Lead (only for members in their assigned pod).
   * Strict Prohibition: Cannot approve own leave!
   */
  approveLeave: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { comments = '' } = req.body;

      const leave = query.get('SELECT * FROM leave_requests WHERE id = ?', [id]);
      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }

      if (!['PENDING', 'RECOMMENDED'].includes(leave.status)) {
        return res.status(400).json({ success: false, message: `Only PENDING or RECOMMENDED leave requests can be approved. Current status: ${leave.status}` });
      }

      // Prohibition of self-approval
      if (req.user.id === leave.user_id) {
        return res.status(403).json({ success: false, message: 'Forbidden. You cannot approve your own leave request.' });
      }

      // Pod Lead authorization check
      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, leave.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only approve leave requests for employees in your assigned pod.' });
        }
      } else if (req.user.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Forbidden. Insufficient permissions to approve leave.' });
      }

      const leaveYear = new Date(leave.start_date).getFullYear();

      // Update balances: transfer from pending to used, reduce remaining
      query.run(`
        UPDATE employee_leave_balances
        SET pending_days = MAX(0, pending_days - ?),
            used_days = used_days + ?,
            remaining_days = remaining_days - ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND leave_type = ? AND year = ?
      `, [leave.duration_days, leave.duration_days, leave.duration_days, leave.user_id, leave.leave_type, leaveYear]);

      query.run(`
        UPDATE leave_requests
        SET status = 'APPROVED',
            approver_id = ?,
            approval_comments = ?,
            reviewed_by = ?,
            review_notes = ?,
            reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [req.user.id, comments.trim(), req.user.id, comments.trim(), id]);

      logAuditEvent(
        req.user.id,
        'APPROVE_LEAVE',
        'LEAVE_REQUEST',
        id,
        `Approved ${leave.duration_days} days ${leave.leave_type} leave request #${id} for user #${leave.user_id}`,
        'PENDING',
        'APPROVED',
        comments || 'Approved by supervisor'
      );

      notificationService.createNotification({
        userId: leave.user_id,
        type: 'LEAVE_STATUS_CHANGED',
        title: 'Leave Request Approved',
        message: `Your ${leave.leave_type} leave request (${leave.start_date} to ${leave.end_date}) was approved.`,
        link: '/employee?tab=leaves',
        metadata: { leaveId: id, status: 'APPROVED' }
      });

      return res.json({
        success: true,
        message: 'Leave request approved successfully.'
      });
    } catch (error) {
      console.error('[leaveController.approveLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to approve leave request.' });
    }
  },

  /**
   * Reject Leave Request
   * RBAC: Admin (organization-wide) or Pod Lead (members in assigned pod).
   * Strict Prohibition: Cannot reject own leave as an approver.
   */
  rejectLeave: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { comments = 'Request rejected.' } = req.body;

      const leave = query.get('SELECT * FROM leave_requests WHERE id = ?', [id]);
      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }

      if (!['PENDING', 'RECOMMENDED'].includes(leave.status)) {
        return res.status(400).json({ success: false, message: `Only PENDING or RECOMMENDED leave requests can be rejected. Current status: ${leave.status}` });
      }

      // Prohibition of self-approval / self-rejection as approver
      if (req.user.id === leave.user_id) {
        return res.status(403).json({ success: false, message: 'Forbidden. You cannot review your own leave request.' });
      }

      // Pod Lead authorization check
      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, leave.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only review leave requests for employees in your assigned pod.' });
        }
      } else if (req.user.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Forbidden. Insufficient permissions to reject leave.' });
      }

      const leaveYear = new Date(leave.start_date).getFullYear();

      // Restore pending days
      query.run(`
        UPDATE employee_leave_balances
        SET pending_days = MAX(0, pending_days - ?),
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND leave_type = ? AND year = ?
      `, [leave.duration_days, leave.user_id, leave.leave_type, leaveYear]);

      query.run(`
        UPDATE leave_requests
        SET status = 'REJECTED',
            approver_id = ?,
            approval_comments = ?,
            reviewed_by = ?,
            review_notes = ?,
            reviewed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [req.user.id, comments.trim(), req.user.id, comments.trim(), id]);

      logAuditEvent(
        req.user.id,
        'REJECT_LEAVE',
        'LEAVE_REQUEST',
        id,
        `Rejected leave request #${id} for user #${leave.user_id}. Reason: ${comments}`,
        'PENDING',
        'REJECTED',
        comments
      );

      notificationService.createNotification({
        userId: leave.user_id,
        type: 'LEAVE_STATUS_CHANGED',
        title: 'Leave Request Rejected',
        message: `Your ${leave.leave_type} leave request (${leave.start_date} to ${leave.end_date}) was rejected. Reason: ${comments}`,
        link: '/employee?tab=leaves',
        metadata: { leaveId: id, status: 'REJECTED' }
      });

      return res.json({
        success: true,
        message: 'Leave request rejected.'
      });
    } catch (error) {
      console.error('[leaveController.rejectLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to reject leave request.' });
    }
  }
};


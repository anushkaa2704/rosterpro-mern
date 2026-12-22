import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

export const compoffController = {
  /**
   * Get Comp-Off Summary / Balance for an employee
   * RBAC: Admin, Pod Lead (within pod), Employee (self)
   */
  getEmployeeBalance: (req, res) => {
    try {
      const targetUserId = parseInt(req.params.userId || req.user.id, 10);
      const today = new Date().toISOString().slice(0, 10);

      // RBAC check
      if (req.user.role === 'EMPLOYEE' && req.user.id !== targetUserId) {
        return res.status(403).json({ success: false, message: 'Forbidden. You can only view your own comp-off balance.' });
      }
      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, targetUserId]);
        if (!podMember && req.user.id !== targetUserId) {
          return res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your assigned pod.' });
        }
      }

      // Approved earnings
      const earnings = query.all(`
        SELECT 
          ce.*,
          b.name as brand_name,
          COALESCE((
            SELECT SUM(cu.days_used)
            FROM compoff_usages cu
            WHERE cu.compoff_earning_id = ce.id AND cu.status IN ('PENDING', 'APPROVED')
          ), 0) as total_consumed
        FROM compoff_earnings ce
        LEFT JOIN brands b ON b.id = ce.brand_id
        WHERE ce.user_id = ?
        ORDER BY ce.worked_date DESC
      `, [targetUserId]);

      let totalEarned = 0;
      let totalUsed = 0;
      let totalPendingUsage = 0;
      let totalExpired = 0;
      let totalAvailable = 0;

      earnings.forEach(e => {
        if (e.status === 'APPROVED') {
          totalEarned += e.days_earned;
          const remainingInRecord = Math.max(0, e.days_earned - e.total_consumed);

          if (e.expiry_date && e.expiry_date < today) {
            totalExpired += remainingInRecord;
          } else {
            totalAvailable += remainingInRecord;
          }
        }
      });

      // Total used from approved usages
      const usages = query.all(`
        SELECT cu.*, ce.worked_date as earned_for_worked_date
        FROM compoff_usages cu
        JOIN compoff_earnings ce ON ce.id = cu.compoff_earning_id
        WHERE cu.user_id = ?
        ORDER BY cu.requested_date DESC
      `, [targetUserId]);

      usages.forEach(u => {
        if (u.status === 'APPROVED') {
          totalUsed += u.days_used;
        } else if (u.status === 'PENDING') {
          totalPendingUsage += u.days_used;
        }
      });

      return res.json({
        success: true,
        summary: {
          userId: targetUserId,
          totalEarned,
          totalUsed,
          totalPendingUsage,
          totalExpired,
          availableBalance: totalAvailable
        },
        earnings,
        usages
      });
    } catch (error) {
      console.error('[compoffController.getEmployeeBalance Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve comp-off balance.' });
    }
  },

  /**
   * Request / Submit Comp-Off Earning
   * Employee can request for themselves; Admin can record for any employee.
   */
  requestEarning: (req, res) => {
    try {
      const {
        userId,
        worked_date,
        days_earned = 1.0,
        reason,
        brand_id
      } = req.body;

      const targetUserId = userId && req.user.role === 'ADMIN' ? parseInt(userId, 10) : req.user.id;

      if (!worked_date || !reason) {
        return res.status(400).json({ success: false, message: 'Worked date and reason are required.' });
      }

      const days = parseFloat(days_earned);
      if (isNaN(days) || (days !== 0.5 && days !== 1.0)) {
        return res.status(400).json({ success: false, message: 'Days earned must be either 0.5 or 1.0.' });
      }

      // Check if employee exists
      const user = query.get('SELECT id, name, is_active FROM users WHERE id = ?', [targetUserId]);
      if (!user || !user.is_active) {
        return res.status(400).json({ success: false, message: 'Invalid or inactive employee.' });
      }

      // Default expiry date: 90 days from worked date
      const worked = new Date(worked_date);
      const expiry = new Date(worked);
      expiry.setDate(expiry.getDate() + 90);
      const expiryDateStr = expiry.toISOString().slice(0, 10);

      const result = query.run(`
        INSERT INTO compoff_earnings (
          user_id, worked_date, days_earned, reason, brand_id, status, expiry_date
        ) VALUES (?, ?, ?, ?, ?, 'PENDING', ?)
      `, [
        targetUserId,
        worked_date,
        days,
        reason.trim(),
        brand_id ? parseInt(brand_id, 10) : null,
        expiryDateStr
      ]);

      const inserted = query.get('SELECT * FROM compoff_earnings WHERE id = ?', [result.lastInsertRowid]);

      logAuditEvent(
        req.user.id,
        'REQUEST_COMPOFF_EARNING',
        `Requested comp-off earning (${days} day) for worked date ${worked_date}`
      );

      return res.status(201).json({
        success: true,
        message: 'Comp-off earning request submitted for approval.',
        earning: inserted
      });
    } catch (error) {
      console.error('[compoffController.requestEarning Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to request comp-off earning.' });
    }
  },

  /**
   * Approve Comp-Off Earning
   * RBAC: Admin (all), Pod Lead (pod members only). Prohibition of self-approval.
   */
  approveEarning: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { comments = '', expiry_date } = req.body;

      const earning = query.get('SELECT * FROM compoff_earnings WHERE id = ?', [id]);
      if (!earning) {
        return res.status(404).json({ success: false, message: 'Comp-off earning request not found.' });
      }

      if (earning.status !== 'PENDING') {
        return res.status(400).json({ success: false, message: `Only PENDING requests can be approved. Current status: ${earning.status}` });
      }

      // Prohibit self-approval
      if (req.user.id === earning.user_id) {
        return res.status(403).json({ success: false, message: 'Forbidden. You cannot approve your own comp-off request.' });
      }

      // Pod Lead authorization check
      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, earning.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only approve comp-off requests for members of your pod.' });
        }
      } else if (req.user.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Forbidden. Insufficient permissions to approve comp-off.' });
      }

      const finalExpiry = expiry_date || earning.expiry_date;

      query.run(`
        UPDATE compoff_earnings
        SET status = 'APPROVED',
            approved_by = ?,
            approval_comments = ?,
            approved_at = CURRENT_TIMESTAMP,
            expiry_date = ?
        WHERE id = ?
      `, [req.user.id, comments.trim(), finalExpiry, id]);

      logAuditEvent(
        req.user.id,
        'APPROVE_COMPOFF_EARNING',
        `Approved comp-off earning #${id} (${earning.days_earned} day) for user #${earning.user_id}`
      );

      return res.json({
        success: true,
        message: 'Comp-off earning request approved.'
      });
    } catch (error) {
      console.error('[compoffController.approveEarning Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to approve comp-off earning.' });
    }
  },

  /**
   * Reject Comp-Off Earning
   */
  rejectEarning: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { comments = 'Request rejected.' } = req.body;

      const earning = query.get('SELECT * FROM compoff_earnings WHERE id = ?', [id]);
      if (!earning) {
        return res.status(404).json({ success: false, message: 'Comp-off earning request not found.' });
      }

      if (earning.status !== 'PENDING') {
        return res.status(400).json({ success: false, message: `Only PENDING requests can be rejected. Current status: ${earning.status}` });
      }

      // Prohibit self review
      if (req.user.id === earning.user_id) {
        return res.status(403).json({ success: false, message: 'Forbidden. You cannot review your own comp-off request.' });
      }

      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, earning.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only review comp-off requests for members of your pod.' });
        }
      } else if (req.user.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Forbidden. Insufficient permissions.' });
      }

      query.run(`
        UPDATE compoff_earnings
        SET status = 'REJECTED',
            approved_by = ?,
            approval_comments = ?,
            approved_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [req.user.id, comments.trim(), id]);

      logAuditEvent(req.user.id, 'REJECT_COMPOFF_EARNING', `Rejected comp-off earning #${id}`);

      return res.json({ success: true, message: 'Comp-off earning request rejected.' });
    } catch (error) {
      console.error('[compoffController.rejectEarning Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to reject comp-off earning.' });
    }
  },

  /**
   * Request / Apply Comp-Off Usage
   * Validates non-expired comp-off earning balance and checks no duplicate / overlapping usage
   */
  requestUsage: (req, res) => {
    try {
      const {
        userId,
        compoff_earning_id,
        requested_date,
        days_used = 1.0,
        reason
      } = req.body;

      const targetUserId = userId && req.user.role === 'ADMIN' ? parseInt(userId, 10) : req.user.id;
      const today = new Date().toISOString().slice(0, 10);

      if (!requested_date || !compoff_earning_id) {
        return res.status(400).json({ success: false, message: 'Requested date and compoff_earning_id are required.' });
      }

      const days = parseFloat(days_used);
      if (isNaN(days) || (days !== 0.5 && days !== 1.0)) {
        return res.status(400).json({ success: false, message: 'Days used must be either 0.5 or 1.0.' });
      }

      // Check earning record
      const earning = query.get('SELECT * FROM compoff_earnings WHERE id = ?', [parseInt(compoff_earning_id, 10)]);
      if (!earning) {
        return res.status(404).json({ success: false, message: 'Comp-off earning credit not found.' });
      }

      if (earning.user_id !== targetUserId) {
        return res.status(400).json({ success: false, message: 'This comp-off credit does not belong to the employee.' });
      }

      if (earning.status !== 'APPROVED') {
        return res.status(400).json({ success: false, message: 'Cannot use a comp-off credit that is not approved.' });
      }

      // Check expiry date
      if (earning.expiry_date && (earning.expiry_date < requested_date || earning.expiry_date < today)) {
        return res.status(400).json({
          success: false,
          message: `This comp-off credit expired on ${earning.expiry_date} and cannot be redeemed.`
        });
      }

      // Check already consumed from this earning
      const consumedRow = query.get(`
        SELECT COALESCE(SUM(days_used), 0) as used
        FROM compoff_usages
        WHERE compoff_earning_id = ? AND status IN ('PENDING', 'APPROVED')
      `, [earning.id]);

      const alreadyConsumed = consumedRow ? consumedRow.used : 0;
      if (alreadyConsumed + days > earning.days_earned) {
        return res.status(400).json({
          success: false,
          message: `Cannot use ${days} day(s). Earning record only has ${earning.days_earned - alreadyConsumed} day(s) remaining.`
        });
      }

      // Check overlapping leave or comp-off usage on requested date
      const overlapLeave = query.get(`
        SELECT id, leave_type FROM leave_requests
        WHERE user_id = ? AND status IN ('PENDING', 'APPROVED')
          AND start_date <= ? AND end_date >= ?
      `, [targetUserId, requested_date, requested_date]);

      if (overlapLeave) {
        return res.status(400).json({
          success: false,
          message: `Cannot request comp-off: Employee already has an active ${overlapLeave.leave_type} leave on ${requested_date}.`
        });
      }

      const overlapUsage = query.get(`
        SELECT id FROM compoff_usages
        WHERE user_id = ? AND requested_date = ? AND status IN ('PENDING', 'APPROVED')
      `, [targetUserId, requested_date]);

      if (overlapUsage) {
        return res.status(400).json({
          success: false,
          message: `Cannot request comp-off: Employee already has an active comp-off scheduled for ${requested_date}.`
        });
      }

      const result = query.run(`
        INSERT INTO compoff_usages (
          user_id, compoff_earning_id, requested_date, days_used, reason, status
        ) VALUES (?, ?, ?, ?, ?, 'PENDING')
      `, [
        targetUserId,
        earning.id,
        requested_date,
        days,
        reason ? reason.trim() : ''
      ]);

      const inserted = query.get('SELECT * FROM compoff_usages WHERE id = ?', [result.lastInsertRowid]);

      logAuditEvent(
        req.user.id,
        'REQUEST_COMPOFF_USAGE',
        `Requested ${days} day comp-off usage on ${requested_date} against earning #${earning.id}`
      );

      return res.status(201).json({
        success: true,
        message: 'Comp-off usage request submitted for approval.',
        usage: inserted
      });
    } catch (error) {
      console.error('[compoffController.requestUsage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to request comp-off usage.' });
    }
  },

  /**
   * Approve Comp-Off Usage
   */
  approveUsage: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { comments = '' } = req.body;

      const usage = query.get('SELECT * FROM compoff_usages WHERE id = ?', [id]);
      if (!usage) {
        return res.status(404).json({ success: false, message: 'Comp-off usage request not found.' });
      }

      if (usage.status !== 'PENDING') {
        return res.status(400).json({ success: false, message: `Only PENDING usage requests can be approved. Current status: ${usage.status}` });
      }

      // Prohibit self approval
      if (req.user.id === usage.user_id) {
        return res.status(403).json({ success: false, message: 'Forbidden. You cannot approve your own comp-off usage.' });
      }

      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, usage.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only approve comp-off requests for members of your pod.' });
        }
      } else if (req.user.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Forbidden. Insufficient permissions.' });
      }

      query.run(`
        UPDATE compoff_usages
        SET status = 'APPROVED',
            approved_by = ?,
            approval_comments = ?,
            approved_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [req.user.id, comments.trim(), id]);

      logAuditEvent(
        req.user.id,
        'APPROVE_COMPOFF_USAGE',
        `Approved comp-off usage #${id} on ${usage.requested_date} for user #${usage.user_id}`
      );

      return res.json({ success: true, message: 'Comp-off usage approved successfully.' });
    } catch (error) {
      console.error('[compoffController.approveUsage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to approve comp-off usage.' });
    }
  },

  /**
   * Reject Comp-Off Usage
   */
  rejectUsage: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { comments = 'Usage request rejected.' } = req.body;

      const usage = query.get('SELECT * FROM compoff_usages WHERE id = ?', [id]);
      if (!usage) {
        return res.status(404).json({ success: false, message: 'Comp-off usage request not found.' });
      }

      if (usage.status !== 'PENDING') {
        return res.status(400).json({ success: false, message: `Only PENDING usage requests can be rejected. Current status: ${usage.status}` });
      }

      if (req.user.id === usage.user_id) {
        return res.status(403).json({ success: false, message: 'Forbidden. You cannot review your own comp-off usage.' });
      }

      if (req.user.role === 'POD_LEAD') {
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [req.user.podId, usage.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only review comp-off requests for members of your pod.' });
        }
      } else if (req.user.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Forbidden. Insufficient permissions.' });
      }

      query.run(`
        UPDATE compoff_usages
        SET status = 'REJECTED',
            approved_by = ?,
            approval_comments = ?,
            approved_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [req.user.id, comments.trim(), id]);

      logAuditEvent(req.user.id, 'REJECT_COMPOFF_USAGE', `Rejected comp-off usage #${id}`);

      return res.json({ success: true, message: 'Comp-off usage request rejected.' });
    } catch (error) {
      console.error('[compoffController.rejectUsage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to reject comp-off usage.' });
    }
  },

  /**
   * Cancel Comp-Off Usage
   * Employee can cancel pending usage; Admin can cancel approved.
   */
  cancelUsage: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const usage = query.get('SELECT * FROM compoff_usages WHERE id = ?', [id]);
      if (!usage) {
        return res.status(404).json({ success: false, message: 'Comp-off usage request not found.' });
      }

      if (['CANCELLED', 'REJECTED'].includes(usage.status)) {
        return res.status(400).json({ success: false, message: `Request is already ${usage.status}.` });
      }

      const isOwner = req.user.id === usage.user_id;
      const isAdmin = req.user.role === 'ADMIN';

      if (!isOwner && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Forbidden. You cannot cancel this request.' });
      }

      if (usage.status === 'APPROVED' && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Approved comp-off can only be cancelled by an Administrator.' });
      }

      query.run(`UPDATE compoff_usages SET status = 'CANCELLED' WHERE id = ?`, [id]);
      logAuditEvent(req.user.id, 'CANCEL_COMPOFF_USAGE', `Cancelled comp-off usage #${id}`);

      return res.json({ success: true, message: 'Comp-off usage request cancelled.' });
    } catch (error) {
      console.error('[compoffController.cancelUsage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to cancel comp-off usage.' });
    }
  }
};


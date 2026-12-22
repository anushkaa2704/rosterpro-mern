import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';
import { analyticsService } from '../services/roster/analyticsService.js';

function resolvePodId(req) {
  if (req.user?.podId) return req.user.podId;
  const leadPod = query.get('SELECT id FROM pods WHERE lead_id = ?', [req.user.id]);
  if (leadPod) return leadPod.id;
  const pm = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [req.user.id]);
  if (pm) return pm.pod_id;
  const firstPod = query.get('SELECT id FROM pods LIMIT 1');
  return firstPod?.id || null;
}

export const podLeadController = {
  /**
   * Get Pod Lead's Assigned Pod Metrics (Phase 6)
   */
  getPodMetrics: (req, res) => {
    try {
      const podId = resolvePodId(req);
      const kpis = analyticsService.getOperationalKPIs({ role: 'POD_LEAD', podId });
      return res.json({ success: true, metrics: { ...kpis, podId } });
    } catch (error) {
      console.error('[PodLead getPodMetrics Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to load pod metrics.' });
    }
  },

  /**
   * Get Pod-Scoped Analytics (Phase 6)
   */
  getPodAnalytics: (req, res) => {
    try {
      const podId = resolvePodId(req);
      const { rosterId, versionId } = req.query;
      const analytics = analyticsService.getRosterAnalytics({
        rosterId: rosterId ? parseInt(rosterId, 10) : null,
        versionId: versionId ? parseInt(versionId, 10) : null,
        podId
      });
      return res.json({ success: true, analytics });
    } catch (error) {
      console.error('[PodLead getPodAnalytics Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to load pod analytics.' });
    }
  },

  /**
   * Get Pod Lead's Assigned Pod Details
   */
  getMyPod: (req, res) => {
    try {
      const podId = resolvePodId(req);
      if (!podId) {
        return res.json({ success: true, pod: null, brands: [], message: 'No active pod assigned.' });
      }

      const pod = query.get(`
        SELECT 
          p.id, 
          p.name, 
          p.code, 
          p.description,
          p.created_at,
          u.name AS lead_name,
          u.email AS lead_email,
          COUNT(pm.user_id) AS member_count
        FROM pods p
        LEFT JOIN users u ON p.lead_id = u.id
        LEFT JOIN pod_memberships pm ON p.id = pm.pod_id
        WHERE p.id = ?
        GROUP BY p.id
      `, [podId]);

      // Get brands handled by pod members
      const brands = query.all(`
        SELECT DISTINCT b.id, b.name, b.code, b.operating_calendar, b.allocation_type
        FROM brands b
        JOIN employee_assignments ea ON b.id = ea.brand_id
        JOIN pod_memberships pm ON ea.user_id = pm.user_id
        WHERE pm.pod_id = ?
      `, [podId]);

      return res.json({ success: true, pod, brands });
    } catch (error) {
      console.error('[GetMyPod Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pod details.' });
    }
  },

  /**
   * Get Members in the Assigned Pod
   */
  getPodMembers: (req, res) => {
    try {
      const podId = resolvePodId(req);
      if (!podId) {
        return res.json({ success: true, podId: null, members: [] });
      }

      const members = query.all(`
        SELECT 
          u.id, 
          u.name, 
          u.email, 
          u.phone,
          u.is_active,
          pm.is_lead,
          pm.joined_at,
          b.name AS assigned_brand,
          b.code AS brand_code,
          pr.code AS process_code,
          ea.assignment_type
        FROM pod_memberships pm
        JOIN users u ON pm.user_id = u.id
        LEFT JOIN employee_assignments ea ON u.id = ea.user_id
        LEFT JOIN brands b ON ea.brand_id = b.id
        LEFT JOIN processes pr ON ea.process_id = pr.id
        WHERE pm.pod_id = ? AND u.role_id = 3
        ORDER BY u.name ASC
      `, [podId]);

      return res.json({ success: true, podId, members });
    } catch (error) {
      console.error('[GetPodMembers Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pod members.' });
    }
  },

  /**
   * Get Monthly Roster strictly for the assigned Pod
   */
  getPodRoster: (req, res) => {
    try {
      const podId = resolvePodId(req);
      const month = req.query.month || '2026-11';

      if (!podId) {
        return res.json({ success: true, podId: null, month, schedules: [] });
      }

      const schedules = query.all(`
        SELECT 
          rs.id,
          rs.date,
          rs.shift_type,
          rs.status,
          u.id AS user_id,
          u.name AS employee_name,
          b.name AS brand_name,
          b.code AS brand_code,
          pr.code AS process_code
        FROM roster_schedules rs
        JOIN users u ON rs.user_id = u.id
        JOIN brands b ON rs.brand_id = b.id
        JOIN processes pr ON rs.process_id = pr.id
        WHERE rs.pod_id = ? AND rs.month = ?
        ORDER BY u.name ASC, rs.date ASC
      `, [podId, month]);

      return res.json({ success: true, podId, month, schedules });
    } catch (error) {
      console.error('[GetPodRoster Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pod roster.' });
    }
  },

  /**
   * Get Leave Requests from Assigned Pod Members
   */
  getPodLeaves: (req, res) => {
    try {
      const podId = resolvePodId(req);
      if (!podId) {
        return res.json({ success: true, podId: null, leaves: [] });
      }

      const leaves = query.all(`
        SELECT 
          lr.id,
          lr.leave_type,
          lr.start_date,
          lr.end_date,
          lr.reason,
          lr.status,
          lr.pod_lead_recommendation,
          lr.review_notes,
          lr.created_at,
          u.id AS user_id,
          u.name AS employee_name,
          u.email AS employee_email
        FROM leave_requests lr
        JOIN users u ON lr.user_id = u.id
        JOIN pod_memberships pm ON u.id = pm.user_id
        WHERE pm.pod_id = ?
        ORDER BY lr.created_at DESC
      `, [podId]);

      return res.json({ success: true, podId, leaves });
    } catch (error) {
      console.error('[GetPodLeaves Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pod leave requests.' });
    }
  },

  /**
   * Submit Recommendation on Pod Member's Leave Request
   */
  recommendLeave: (req, res) => {
    try {
      const { id } = req.params;
      const { recommendation, notes } = req.body; // 'APPROVE' or 'REJECT'
      const podId = req.user.podId;

      if (!['APPROVE', 'REJECT'].includes(recommendation)) {
        return res.status(400).json({ success: false, message: "Recommendation must be 'APPROVE' or 'REJECT'." });
      }

      // Verify the leave belongs to a member of this Pod Lead's pod
      const leave = query.get(`
        SELECT lr.id, lr.user_id, pm.pod_id
        FROM leave_requests lr
        JOIN pod_memberships pm ON lr.user_id = pm.user_id
        WHERE lr.id = ?
      `, [id]);

      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }

      if (leave.pod_id !== podId && req.user.role !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Forbidden. You can only recommend decisions on leaves for your assigned pod members.'
        });
      }

      query.run(`
        UPDATE leave_requests
        SET pod_lead_recommendation = ?, 
            status = 'RECOMMENDED', 
            review_notes = COALESCE(?, review_notes),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [recommendation, notes || null, id]);

      logAuditEvent(req.user.id, 'RECOMMEND_LEAVE', 'LEAVE_REQUESTS', id, `Pod Lead recommended ${recommendation} for leave #${id}`);

      return res.json({ success: true, message: `Recommendation '${recommendation}' submitted to Operations Admin.` });
    } catch (error) {
      console.error('[RecommendLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit recommendation.' });
    }
  },

  /**
   * Submit Roster Change Request to Admin
   */
  submitChangeRequest: (req, res) => {
    try {
      const targetUserId = req.body.targetUserId || req.body.userId;
      const { date, proposedShift, reason } = req.body;
      const currentShift = req.body.currentShift || 'GENERAL';
      let podId = req.user.podId;

      if (!podId) {
        const pm = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [req.user.id]);
        podId = pm?.pod_id;
      }

      if (!targetUserId || !date || !proposedShift || !reason) {
        return res.status(400).json({ success: false, message: 'Employee, date, proposed shift, and justification reason are required.' });
      }

      // Verify target employee belongs to this pod if podId is established
      if (podId) {
        const membership = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ?', [targetUserId]);
        if (membership && membership.pod_id !== podId) {
          return res.status(403).json({ success: false, message: 'Target employee is not a member of your pod.' });
        }
      }

      const result = query.run(`
        INSERT INTO roster_change_requests (pod_id, requested_by, target_user_id, date, current_shift, proposed_shift, reason, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING')
      `, [podId || null, req.user.id, targetUserId, date, currentShift, proposedShift, reason.trim()]);

      logAuditEvent(req.user.id, 'SUBMIT_ROSTER_CHANGE', 'ROSTER_CHANGE_REQUESTS', result.lastInsertRowid, `Change requested for user ${targetUserId} on ${date}`);

      return res.status(201).json({
        success: true,
        message: 'Roster change request submitted to Operations Admin for approval.',
        requestId: result.lastInsertRowid
      });
    } catch (error) {
      console.error('[SubmitChangeRequest Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to submit roster change request.' });
    }
  },

  /**
   * View Status of Submitted Change Requests
   */
  getChangeRequests: (req, res) => {
    try {
      let podId = req.user.podId;
      if (!podId) {
        const pm = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [req.user.id]);
        podId = pm?.pod_id;
      }

      if (!podId) {
        return res.json({ success: true, requests: [], changeRequests: [] });
      }

      const requests = query.all(`
        SELECT 
          rcr.id,
          rcr.date,
          rcr.current_shift,
          rcr.proposed_shift,
          rcr.reason,
          rcr.status,
          rcr.created_at,
          COALESCE(u.name, 'Employee') AS employee_name
        FROM roster_change_requests rcr
        LEFT JOIN users u ON rcr.target_user_id = u.id
        WHERE rcr.pod_id = ?
        ORDER BY rcr.created_at DESC
      `, [podId]);

      return res.json({ success: true, requests, changeRequests: requests });
    } catch (error) {
      console.error('[GetChangeRequests Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve change requests.' });
    }
  }
};


import bcrypt from 'bcryptjs';
import { db, query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';
import { analyticsService } from '../services/roster/analyticsService.js';
import { resetToCleanSlate } from '../database/clean-slate.js';

export const adminController = {
  /**
   * Organization-wide Dashboard Metrics (Phase 6 Live DB-Driven KPIs)
   */
  getMetrics: (req, res) => {
    try {
      const kpis = analyticsService.getOperationalKPIs({ role: 'ADMIN' });
      return res.json({
        success: true,
        metrics: {
          totalEmployees: kpis.activeEmployees,
          activeEmployees: kpis.activeEmployees,
          totalPods: kpis.totalPods,
          totalBrands: kpis.totalBrands,
          totalProcesses: kpis.totalProcesses,
          publishedRosters: kpis.publishedRosters,
          pendingLeaves: kpis.pendingLeaves,
          activeConflicts: kpis.openCriticalConflicts,
          coverageRate: kpis.coveragePercentage,
          totalGapsCount: kpis.totalGapsCount,
          currentMonth: kpis.activeRosterMonth
        }
      });
    } catch (error) {
      console.error('[Admin Metrics Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to load organization metrics.' });
    }
  },

  /**
   * Organization-wide Visual Analytics & Workforce Insights (Phase 6)
   */
  getAnalytics: (req, res) => {
    try {
      const { rosterId, versionId } = req.query;
      const analytics = analyticsService.getRosterAnalytics({
        rosterId: rosterId ? parseInt(rosterId, 10) : null,
        versionId: versionId ? parseInt(versionId, 10) : null
      });
      return res.json({ success: true, analytics });
    } catch (error) {
      console.error('[Admin Analytics Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to load analytics.' });
    }
  },

  /**
   * List All Employees
   */
  getEmployees: (req, res) => {
    try {
      const employees = query.all(`
        SELECT 
          u.id, 
          u.name, 
          u.email, 
          u.phone,
          u.is_active, 
          u.created_at,
          r.name AS role,
          p.id AS pod_id,
          p.name AS pod_name,
          pm.is_lead,
          GROUP_CONCAT(DISTINCT b.name) as assigned_brands,
          GROUP_CONCAT(DISTINCT pr.code) as assigned_processes
        FROM users u
        JOIN roles r ON u.role_id = r.id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods p ON pm.pod_id = p.id
        LEFT JOIN employee_assignments ea ON u.id = ea.user_id
        LEFT JOIN brands b ON ea.brand_id = b.id
        LEFT JOIN processes pr ON ea.process_id = pr.id
        GROUP BY u.id
        ORDER BY u.role_id ASC, u.name ASC
      `);

      return res.json({ success: true, employees });
    } catch (error) {
      console.error('[GetEmployees Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve employees.' });
    }
  },

  /**
   * Create New Employee
   */
  createEmployee: (req, res) => {
    try {
      const { name, email, password, roleId, podId, brandId, processId } = req.body;

      if (!name || !email || !password) {
        return res.status(400).json({ success: false, message: 'Name, email and password are required.' });
      }

      const existing = query.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', [email.trim()]);
      if (existing) {
        return res.status(400).json({ success: false, message: 'An employee with this email already exists.' });
      }

      const salt = bcrypt.genSaltSync(10);
      const hash = bcrypt.hashSync(password, salt);

      const targetRoleId = roleId ? parseInt(roleId, 10) : 3; // Default EMPLOYEE

      const result = query.run(`
        INSERT INTO users (name, email, password_hash, role_id, is_active)
        VALUES (?, ?, ?, ?, 1)
      `, [name.trim(), email.trim(), hash, targetRoleId]);

      const newUserId = result.lastInsertRowid;

      // Assign to Pod if provided
      if (podId) {
        const isLead = targetRoleId === 2 ? 1 : 0;
        query.run(`
          INSERT INTO pod_memberships (pod_id, user_id, is_lead)
          VALUES (?, ?, ?)
        `, [podId, newUserId, isLead]);

        if (isLead) {
          query.run('UPDATE pods SET lead_id = ? WHERE id = ?', [newUserId, podId]);
        }
      }

      // Assign Brand & Process if provided
      if (brandId && processId) {
        const procExists = query.get('SELECT id FROM processes WHERE id = ?', [processId]);
        const validProcId = procExists ? procExists.id : query.get('SELECT id FROM processes LIMIT 1')?.id;
        if (validProcId) {
          query.run(`
            INSERT INTO employee_assignments (user_id, brand_id, process_id, assignment_type, is_primary)
            VALUES (?, ?, ?, 'DEDICATED', 1)
          `, [newUserId, brandId, validProcId]);
        }
      }

      logAuditEvent(req.user.id, 'CREATE_USER', 'USERS', newUserId, `Admin created user ${email} with role ID ${targetRoleId}`);

      return res.status(201).json({
        success: true,
        message: 'Employee created successfully.',
        employeeId: newUserId
      });
    } catch (error) {
      console.error('[CreateEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create employee.' });
    }
  },

  /**
   * Update Employee Account or Toggle Active Status
   */
  updateEmployee: (req, res) => {
    try {
      const { id } = req.params;
      const { name, email, isActive, roleId, podId } = req.body;

      const user = query.get('SELECT * FROM users WHERE id = ?', [id]);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      const updatedName = name !== undefined ? name.trim() : user.name;
      const updatedEmail = email !== undefined ? email.trim() : user.email;
      const updatedActive = isActive !== undefined ? (isActive ? 1 : 0) : user.is_active;
      const updatedRoleId = roleId !== undefined ? parseInt(roleId, 10) : user.role_id;

      query.run(`
        UPDATE users
        SET name = ?, email = ?, is_active = ?, role_id = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [updatedName, updatedEmail, updatedActive, updatedRoleId, id]);

      // Update pod membership if provided
      if (podId !== undefined) {
        query.run('DELETE FROM pod_memberships WHERE user_id = ?', [id]);
        if (podId) {
          const isLead = updatedRoleId === 2 ? 1 : 0;
          query.run('INSERT INTO pod_memberships (pod_id, user_id, is_lead) VALUES (?, ?, ?)', [podId, id, isLead]);
        }
      }

      logAuditEvent(req.user.id, 'UPDATE_USER', 'USERS', id, `Admin updated user ${id} (Active: ${updatedActive})`);

      return res.json({ success: true, message: 'Employee updated successfully.' });
    } catch (error) {
      console.error('[UpdateEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update employee.' });
    }
  },

  /**
   * List All Pods with Leads & Member Counts
   */
  getPods: (req, res) => {
    try {
      const pods = query.all(`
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
        GROUP BY p.id
        ORDER BY p.id ASC
      `);

      return res.json({ success: true, pods });
    } catch (error) {
      console.error('[GetPods Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pods.' });
    }
  },

  /**
   * List All Brands & Calendars
   */
  getBrands: (req, res) => {
    try {
      const brands = query.all(`
        SELECT 
          b.id, 
          b.name, 
          b.code, 
          b.operating_calendar, 
          b.allocation_type, 
          b.sla_target,
          b.description,
          b.contact_email,
          b.contact_phone,
          b.status,
          b.created_at,
          b.updated_at,
          (
            SELECT COUNT(*) 
            FROM brand_processes bp 
            WHERE bp.brand_id = b.id AND bp.status = 'ACTIVE'
          ) AS process_count,
          COUNT(DISTINCT ea.user_id) as assigned_staff_count,
          COUNT(DISTINCT ea.user_id) as assigned_employee_count
        FROM brands b
        LEFT JOIN employee_assignments ea ON b.id = ea.brand_id
        GROUP BY b.id
        ORDER BY b.name ASC
      `);

      return res.json({ success: true, brands });
    } catch (error) {
      console.error('[GetBrands Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve brands.' });
    }
  },

  /**
   * List All Organization Leave Requests
   */
  getLeaveRequests: (req, res) => {
    try {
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
          u.email AS employee_email,
          p.name AS pod_name,
          p.id AS pod_id
        FROM leave_requests lr
        JOIN users u ON lr.user_id = u.id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods p ON pm.pod_id = p.id
        ORDER BY lr.created_at DESC
      `);

      return res.json({ success: true, leaves });
    } catch (error) {
      console.error('[GetLeaveRequests Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve leave requests.' });
    }
  },

  /**
   * Approve or Reject Leave Request
   */
  reviewLeaveRequest: (req, res) => {
    try {
      const { id } = req.params;
      const { status, reviewNotes } = req.body;

      if (!['APPROVED', 'REJECTED'].includes(status)) {
        return res.status(400).json({ success: false, message: "Status must be 'APPROVED' or 'REJECTED'." });
      }

      if (status === 'APPROVED') {
        const leave = query.get('SELECT * FROM leave_requests WHERE id = ?', [id]);
        if (leave) {
          const leaveYear = new Date(leave.start_date).getFullYear();
          query.run(`
            UPDATE employee_leave_balances
            SET pending_days = MAX(0, pending_days - ?),
                used_days = used_days + ?,
                remaining_days = remaining_days - ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ? AND leave_type = ? AND year = ?
          `, [leave.duration_days, leave.duration_days, leave.duration_days, leave.user_id, leave.leave_type, leaveYear]);
        }
      }

      query.run(`
        UPDATE leave_requests
        SET status = ?, approver_id = ?, reviewed_by = ?, review_notes = ?, approval_comments = ?, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [status, req.user.id, req.user.id, reviewNotes || '', reviewNotes || '', id]);

      logAuditEvent(req.user.id, 'REVIEW_LEAVE', 'LEAVE_REQUESTS', id, `Admin set leave request #${id} to ${status}`);

      return res.json({ success: true, message: `Leave request ${status.toLowerCase()} successfully.` });
    } catch (error) {
      console.error('[ReviewLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update leave request.' });
    }
  },

  /**
   * Organization Full Roster Schedule View
   */
  getRosterSchedule: (req, res) => {
    try {
      const month = req.query.month || '2026-11';
      const podId = req.query.podId ? parseInt(req.query.podId, 10) : null;

      let sql = `
        SELECT 
          rs.id,
          rs.date,
          rs.shift_type,
          rs.status,
          u.id AS user_id,
          u.name AS employee_name,
          u.email AS employee_email,
          p.id AS pod_id,
          p.name AS pod_name,
          b.name AS brand_name,
          b.code AS brand_code,
          pr.code AS process_code
        FROM roster_schedules rs
        JOIN users u ON rs.user_id = u.id
        JOIN pods p ON rs.pod_id = p.id
        JOIN brands b ON rs.brand_id = b.id
        JOIN processes pr ON rs.process_id = pr.id
        WHERE rs.month = ?
      `;

      const params = [month];
      if (podId) {
        sql += ` AND rs.pod_id = ?`;
        params.push(podId);
      }
      sql += ` ORDER BY p.id ASC, u.name ASC, rs.date ASC`;

      const schedules = query.all(sql, params);

      return res.json({ success: true, month, schedules });
    } catch (error) {
      console.error('[GetRosterSchedule Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve roster schedules.' });
    }
  },

  /**
   * View Audit Logs
   */
  getAuditLogs: (req, res) => {
    try {
      let logs = [];
      try {
        logs = query.all(`
          SELECT 
            al.id,
            al.action,
            al.entity_type,
            al.entity_id,
            al.details,
            al.created_at,
            u.name as user_name,
            u.email as user_email
          FROM audit_logs al
          LEFT JOIN users u ON al.user_id = u.id
          ORDER BY al.created_at DESC
          LIMIT 100
        `);
      } catch (err) {
        logs = [];
      }

      return res.json({ success: true, logs });
    } catch (error) {
      console.error('[GetAuditLogs Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve audit logs.' });
    }
  },

  /**
   * Delete Employee or Pod Lead Account cleanly with cascading cleanup
   */
  deleteEmployee: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (!id) return res.status(400).json({ success: false, message: 'Valid employee ID required.' });

      const target = query.get('SELECT id, name, role_id FROM users WHERE id = ?', [id]);
      if (!target) return res.status(404).json({ success: false, message: 'Employee not found.' });

      if (target.role_id === 1) {
        return res.status(403).json({ success: false, message: 'Cannot delete Super Admin account.' });
      }

      // Cascading cleanups
      query.run('DELETE FROM pod_memberships WHERE user_id = ?', [id]);
      query.run('DELETE FROM employee_assignments WHERE user_id = ?', [id]);
      query.run('DELETE FROM roster_assignments WHERE user_id = ?', [id]);
      query.run('DELETE FROM roster_schedules WHERE user_id = ?', [id]);
      query.run('DELETE FROM leave_requests WHERE user_id = ?', [id]);
      query.run('DELETE FROM employee_leave_balances WHERE user_id = ?', [id]);
      query.run('DELETE FROM employee_weekly_offs WHERE user_id = ?', [id]);
      query.run('DELETE FROM compoff_earnings WHERE user_id = ?', [id]);
      query.run('DELETE FROM compoff_usages WHERE user_id = ?', [id]);
      query.run('DELETE FROM availability_records WHERE user_id = ?', [id]);
      query.run('DELETE FROM availability_restrictions WHERE user_id = ?', [id]);
      query.run('DELETE FROM roster_change_requests WHERE requested_by = ? OR target_user_id = ?', [id, id]);
      query.run('UPDATE pods SET lead_id = NULL WHERE lead_id = ?', [id]);

      query.run('DELETE FROM users WHERE id = ?', [id]);

      logAuditEvent(req.user.id, 'DELETE_EMPLOYEE', 'USERS', id, `Admin permanently deleted employee '${target.name}'`);

      return res.json({ success: true, message: `Employee '${target.name}' permanently deleted.` });
    } catch (error) {
      console.error('[Admin deleteEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to delete employee.' });
    }
  },

  /**
   * Delete Brand cleanly with cascading cleanup
   */
  deleteBrand: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (!id) return res.status(400).json({ success: false, message: 'Valid brand ID required.' });

      const brand = query.get('SELECT id, name FROM brands WHERE id = ?', [id]);
      if (!brand) return res.status(404).json({ success: false, message: 'Brand not found.' });

      // Cascading cleanups
      query.run('DELETE FROM brand_processes WHERE brand_id = ?', [id]);
      query.run('DELETE FROM employee_assignments WHERE brand_id = ?', [id]);
      query.run('DELETE FROM roster_assignments WHERE brand_id = ?', [id]);
      query.run('DELETE FROM roster_schedules WHERE brand_id = ?', [id]);
      query.run('DELETE FROM roster_coverage_gaps WHERE brand_id = ?', [id]);
      query.run('DELETE FROM calendar_holidays WHERE brand_id = ?', [id]);

      query.run('DELETE FROM brands WHERE id = ?', [id]);

      logAuditEvent(req.user.id, 'DELETE_BRAND', 'BRANDS', id, `Admin permanently deleted brand '${brand.name}'`);

      return res.json({ success: true, message: `Brand '${brand.name}' permanently deleted.` });
    } catch (error) {
      console.error('[Admin deleteBrand Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to delete brand.' });
    }
  },

  /**
   * Complete System Reset (Wipes all employees, pod leads, brands, assignments, and rosters)
   */
  systemReset: (req, res) => {
    try {
      resetToCleanSlate();
      logAuditEvent(req.user.id, 'SYSTEM_RESET', 'SYSTEM', 0, 'Admin performed a complete clean state reset (0 employees, 0 pod leads)');

      return res.json({
        success: true,
        message: 'System reset completed successfully. 0 employees, 0 pod leads. Ready for clean manual setup.'
      });
    } catch (error) {
      console.error('[Admin systemReset Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to perform system reset.' });
    }
  },

  /**
   * Reseed Official Assessment Dataset (30 personnel, 3 pods, 6 brands, 4 processes)
   */
  reseedAssessment: (req, res) => {
    try {
      const result = seedAssessmentData();
      logAuditEvent(req.user.id, 'SYSTEM_RESEED', 'SYSTEM', 0, 'Admin reseeded official 30-person workforce dataset');
      return res.json({
        success: true,
        message: `Assessment dataset successfully reseeded (${result.count} workforce members across 3 pods & 6 brands).`
      });
    } catch (error) {
      console.error('[Admin reseedAssessment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to reseed assessment dataset.' });
    }
  }
};


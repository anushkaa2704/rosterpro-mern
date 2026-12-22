import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

export const assignmentController = {
  /**
   * List Employee Brand-Process Assignments with Filters and RBAC Scoping
   */
  getAssignments: (req, res) => {
    try {
      const {
        search = '',
        userId,
        brandId,
        processId,
        podId,
        status,
        assignmentType,
        page = 1,
        limit = 10
      } = req.query;

      const userRole = req.user.role;
      const userPodId = req.user.podId;
      const currentUserId = req.user.id;

      let whereClauses = [];
      let params = [];

      // RBAC Scoping:
      // Employee can ONLY see their own assignments
      if (userRole === 'EMPLOYEE') {
        whereClauses.push('ea.user_id = ?');
        params.push(currentUserId);
      }
      // Pod Lead can ONLY see assignments of employees belonging to their pod
      else if (userRole === 'POD_LEAD') {
        if (!userPodId) {
          return res.status(403).json({ success: false, message: 'You are not assigned to manage any active pod.' });
        }
        whereClauses.push('pm.pod_id = ?');
        params.push(userPodId);
      }

      // Filter by specified User ID
      if (userId) {
        whereClauses.push('ea.user_id = ?');
        params.push(parseInt(userId, 10));
      }

      // Filter by Brand ID
      if (brandId) {
        whereClauses.push('ea.brand_id = ?');
        params.push(parseInt(brandId, 10));
      }

      // Filter by Process ID
      if (processId) {
        whereClauses.push('ea.process_id = ?');
        params.push(parseInt(processId, 10));
      }

      // Filter by Pod ID (for Admin)
      if (podId && userRole === 'ADMIN') {
        whereClauses.push('pm.pod_id = ?');
        params.push(parseInt(podId, 10));
      }

      // Filter by Status (ACTIVE / INACTIVE)
      if (status && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        whereClauses.push('ea.status = ?');
        params.push(status.toUpperCase());
      }

      // Filter by Assignment Type (DEDICATED / SHARED)
      if (assignmentType && ['DEDICATED', 'SHARED'].includes(assignmentType.toUpperCase())) {
        whereClauses.push('ea.assignment_type = ?');
        params.push(assignmentType.toUpperCase());
      }

      // Search by employee name, employee_id, brand name, process name
      if (search && search.trim()) {
        const searchTerm = `%${search.trim()}%`;
        whereClauses.push('(u.name LIKE ? OR u.employee_id LIKE ? OR b.name LIKE ? OR p.name LIKE ?)');
        params.push(searchTerm, searchTerm, searchTerm, searchTerm);
      }

      const whereSQL = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

      // Count total matching
      const countRow = query.get(`
        SELECT COUNT(*) as total
        FROM employee_assignments ea
        JOIN users u ON ea.user_id = u.id
        JOIN brands b ON ea.brand_id = b.id
        JOIN processes p ON ea.process_id = p.id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        ${whereSQL}
      `, params);
      const total = countRow ? countRow.total : 0;

      const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
      const limitVal = parseInt(limit, 10);

      const assignments = query.all(`
        SELECT 
          ea.id,
          ea.user_id,
          u.employee_id,
          u.name AS employee_name,
          u.email AS employee_email,
          u.is_active AS employee_active,
          pod.id AS pod_id,
          pod.name AS pod_name,
          ea.brand_id,
          b.name AS brand_name,
          b.code AS brand_code,
          b.status AS brand_status,
          ea.process_id,
          p.name AS process_name,
          p.code AS process_code,
          p.status AS process_status,
          ea.assignment_type,
          ea.is_primary,
          ea.start_date,
          ea.end_date,
          ea.status,
          ea.created_at
        FROM employee_assignments ea
        JOIN users u ON ea.user_id = u.id
        JOIN brands b ON ea.brand_id = b.id
        JOIN processes p ON ea.process_id = p.id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods pod ON pm.pod_id = pod.id
        ${whereSQL}
        ORDER BY ea.id DESC
        LIMIT ? OFFSET ?
      `, [...params, limitVal, offset]).map(a => ({
        ...a,
        is_primary: Boolean(a.is_primary)
      }));

      return res.json({
        success: true,
        assignments,
        pagination: {
          total,
          page: parseInt(page, 10),
          limit: limitVal,
          totalPages: Math.ceil(total / limitVal) || 1
        }
      });
    } catch (error) {
      console.error('[assignmentController.getAssignments Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve assignments.' });
    }
  },

  /**
   * Create New Employee Assignment
   * Admin only
   */
  createAssignment: (req, res) => {
    try {
      let {
        userId,
        employeeId,
        brandId,
        processId,
        assignmentType = 'DEDICATED',
        isPrimary = true,
        startDate = null,
        endDate = null
      } = req.body;

      // 1. Resolve numeric User ID
      let targetUserId = userId ? parseInt(userId, 10) : null;
      if (!targetUserId && employeeId) {
        const userByEmpId = query.get('SELECT id FROM users WHERE employee_id = ?', [employeeId.trim()]);
        if (userByEmpId) {
          targetUserId = userByEmpId.id;
        }
      }

      if (!targetUserId) {
        return res.status(400).json({ success: false, message: 'Please select a valid employee.' });
      }

      // 2. Verify Employee exists and is active
      const employee = query.get('SELECT id, name, employee_id, is_active FROM users WHERE id = ?', [targetUserId]);
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Selected employee does not exist.' });
      }
      if (!employee.is_active) {
        return res.status(400).json({
          success: false,
          message: `Cannot assign inactive employee '${employee.name}' (${employee.employee_id}). Reactivate employee first.`
        });
      }

      // RBAC check: Pod Lead can only assign employees in their own pod
      if (req.user.role === 'POD_LEAD') {
        let userPodId = req.user.podId;
        if (!userPodId) {
          const pm = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [req.user.id]);
          userPodId = pm?.pod_id;
        }
        if (!userPodId) {
          return res.status(403).json({ success: false, message: 'You are not assigned to manage any active pod.' });
        }
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [userPodId, targetUserId]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only assign employees who belong to your pod.' });
        }
      }

      // 3. Verify Brand exists and is active
      const targetBrandId = parseInt(brandId, 10);
      if (!targetBrandId) {
        return res.status(400).json({ success: false, message: 'Please select a valid brand.' });
      }

      const brand = query.get('SELECT id, name, code, status FROM brands WHERE id = ?', [targetBrandId]);
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Selected brand does not exist.' });
      }
      if (brand.status !== 'ACTIVE') {
        return res.status(400).json({
          success: false,
          message: `Cannot assign employee to INACTIVE brand '${brand.name}'. Please reactivate the brand first.`
        });
      }

      // 4. Verify Process belongs to the selected Brand
      const targetProcessId = parseInt(processId, 10);
      if (!targetProcessId) {
        return res.status(400).json({ success: false, message: 'Please select a valid process.' });
      }

      let brandProcess = query.get(`
        SELECT bp.id, bp.status, p.name AS process_name 
        FROM brand_processes bp
        JOIN processes p ON bp.process_id = p.id
        WHERE bp.brand_id = ? AND bp.process_id = ?
      `, [targetBrandId, targetProcessId]);

      if (!brandProcess) {
        // Auto-attach process to brand if not yet present
        query.run(`
          INSERT INTO brand_processes (brand_id, process_id, status, min_staffing, target_staffing)
          VALUES (?, ?, 'ACTIVE', 1, 1)
        `, [targetBrandId, targetProcessId]);

        brandProcess = query.get(`
          SELECT bp.id, bp.status, p.name AS process_name 
          FROM brand_processes bp
          JOIN processes p ON bp.process_id = p.id
          WHERE bp.brand_id = ? AND bp.process_id = ?
        `, [targetBrandId, targetProcessId]);
      }

      if (brandProcess.status !== 'ACTIVE') {
        return res.status(400).json({
          success: false,
          message: `The process '${brandProcess.process_name}' under brand '${brand.name}' is currently INACTIVE.`
        });
      }

      // 5. Prevent Duplicate Active Assignment
      const duplicate = query.get(`
        SELECT id FROM employee_assignments
        WHERE user_id = ? AND brand_id = ? AND process_id = ? AND status = 'ACTIVE'
      `, [targetUserId, targetBrandId, targetProcessId]);

      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Employee '${employee.name}' is already actively assigned to '${brand.name} - ${brandProcess.process_name}'.`
        });
      }

      // 6. Validate Dates
      if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
        return res.status(400).json({ success: false, message: 'Start date cannot be after end date.' });
      }

      const cleanType = ['DEDICATED', 'SHARED'].includes(assignmentType.toUpperCase()) ? assignmentType.toUpperCase() : 'DEDICATED';
      const isPrimaryVal = isPrimary ? 1 : 0;

      // If set as primary, ensure consistency (or mark others as secondary if desired)
      if (isPrimaryVal) {
        // We can allow one primary assignment per employee
        query.run('UPDATE employee_assignments SET is_primary = 0 WHERE user_id = ?', [targetUserId]);
      }

      const result = query.run(`
        INSERT INTO employee_assignments (
          user_id, brand_id, process_id, assignment_type, is_primary, start_date, end_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
      `, [
        targetUserId,
        targetBrandId,
        targetProcessId,
        cleanType,
        isPrimaryVal,
        startDate || new Date().toISOString().slice(0, 10),
        endDate || null
      ]);

      const created = query.get(`
        SELECT 
          ea.*,
          u.name AS employee_name,
          u.employee_id,
          b.name AS brand_name,
          b.code AS brand_code,
          p.name AS process_name,
          p.code AS process_code
        FROM employee_assignments ea
        JOIN users u ON ea.user_id = u.id
        JOIN brands b ON ea.brand_id = b.id
        JOIN processes p ON ea.process_id = p.id
        WHERE ea.id = ?
      `, [result.lastInsertRowid]);

      logAuditEvent(
        req.user.id,
        'CREATE_ASSIGNMENT',
        `Assigned employee ${employee.name} to ${brand.name} - ${brandProcess.process_name} (${cleanType})`
      );

      return res.status(201).json({
        success: true,
        message: `Employee '${employee.name}' successfully assigned to '${brand.name} - ${brandProcess.process_name}'.`,
        assignment: {
          ...created,
          is_primary: Boolean(created.is_primary)
        }
      });
    } catch (error) {
      console.error('[assignmentController.createAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create employee assignment.' });
    }
  },

  /**
   * Update Employee Assignment
   * Admin only
   */
  updateAssignment: (req, res) => {
    try {
      const assignmentId = parseInt(req.params.id, 10);
      if (!assignmentId) {
        return res.status(400).json({ success: false, message: 'Invalid assignment ID specified.' });
      }

      const existing = query.get('SELECT * FROM employee_assignments WHERE id = ?', [assignmentId]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Assignment record not found.' });
      }

      // RBAC check: Pod Lead can only update assignments for employees in their own pod
      if (req.user.role === 'POD_LEAD') {
        let userPodId = req.user.podId;
        if (!userPodId) {
          const pm = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [req.user.id]);
          userPodId = pm?.pod_id;
        }
        if (!userPodId) {
          return res.status(403).json({ success: false, message: 'You are not assigned to manage any active pod.' });
        }
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [userPodId, existing.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only update assignments for employees in your pod.' });
        }
      }

      const {
        assignmentType,
        isPrimary,
        startDate,
        endDate,
        status
      } = req.body;

      const finalType = assignmentType !== undefined && ['DEDICATED', 'SHARED'].includes(assignmentType.toUpperCase())
        ? assignmentType.toUpperCase()
        : existing.assignment_type;

      const finalPrimary = isPrimary !== undefined ? (isPrimary ? 1 : 0) : existing.is_primary;
      const finalStart = startDate !== undefined ? startDate : existing.start_date;
      const finalEnd = endDate !== undefined ? endDate : existing.end_date;
      const finalStatus = status !== undefined && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())
        ? status.toUpperCase()
        : existing.status;

      if (finalStart && finalEnd && new Date(finalStart) > new Date(finalEnd)) {
        return res.status(400).json({ success: false, message: 'Start date cannot be after end date.' });
      }

      if (finalPrimary && !existing.is_primary) {
        // Demote other primary assignments for this employee
        query.run('UPDATE employee_assignments SET is_primary = 0 WHERE user_id = ?', [existing.user_id]);
      }

      query.run(`
        UPDATE employee_assignments
        SET assignment_type = ?, is_primary = ?, start_date = ?, end_date = ?, status = ?
        WHERE id = ?
      `, [finalType, finalPrimary, finalStart, finalEnd, finalStatus, assignmentId]);

      logAuditEvent(req.user.id, 'UPDATE_ASSIGNMENT', `Updated assignment #${assignmentId}`);

      return res.json({
        success: true,
        message: 'Assignment updated successfully.'
      });
    } catch (error) {
      console.error('[assignmentController.updateAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update assignment.' });
    }
  },

  /**
   * Toggle Assignment Status (ACTIVE / INACTIVE)
   * Admin only
   */
  updateAssignmentStatus: (req, res) => {
    try {
      const assignmentId = parseInt(req.params.id, 10);
      const { status } = req.body;

      if (!assignmentId) {
        return res.status(400).json({ success: false, message: 'Invalid assignment ID specified.' });
      }

      if (!status || !['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        return res.status(400).json({ success: false, message: "Status must be 'ACTIVE' or 'INACTIVE'." });
      }

      const existing = query.get('SELECT * FROM employee_assignments WHERE id = ?', [assignmentId]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Assignment record not found.' });
      }

      // RBAC check: Pod Lead can only update assignments for employees in their own pod
      if (req.user.role === 'POD_LEAD') {
        let userPodId = req.user.podId;
        if (!userPodId) {
          const pm = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [req.user.id]);
          userPodId = pm?.pod_id;
        }
        if (!userPodId) {
          return res.status(403).json({ success: false, message: 'You are not assigned to manage any active pod.' });
        }
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [userPodId, existing.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only update assignments for employees in your pod.' });
        }
      }

      const targetStatus = status.toUpperCase();
      query.run('UPDATE employee_assignments SET status = ? WHERE id = ?', [targetStatus, assignmentId]);

      logAuditEvent(req.user.id, 'UPDATE_ASSIGNMENT_STATUS', `Changed status of assignment #${assignmentId} to ${targetStatus}`);

      return res.json({
        success: true,
        message: `Assignment status changed to ${targetStatus}.`,
        assignmentId,
        status: targetStatus
      });
    } catch (error) {
      console.error('[assignmentController.updateAssignmentStatus Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update assignment status.' });
    }
  },

  /**
   * Delete Assignment (or soft-deactivate)
   * Admin only
   */
  deleteAssignment: (req, res) => {
    try {
      const assignmentId = parseInt(req.params.id, 10);
      if (!assignmentId) {
        return res.status(400).json({ success: false, message: 'Invalid assignment ID specified.' });
      }

      const existing = query.get('SELECT * FROM employee_assignments WHERE id = ?', [assignmentId]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Assignment record not found.' });
      }

      // RBAC check: Pod Lead can only update assignments for employees in their own pod
      if (req.user.role === 'POD_LEAD') {
        let userPodId = req.user.podId;
        if (!userPodId) {
          const pm = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [req.user.id]);
          userPodId = pm?.pod_id;
        }
        if (!userPodId) {
          return res.status(403).json({ success: false, message: 'You are not assigned to manage any active pod.' });
        }
        const podMember = query.get('SELECT id FROM pod_memberships WHERE pod_id = ? AND user_id = ?', [userPodId, existing.user_id]);
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only update assignments for employees in your pod.' });
        }
      }

      query.run('DELETE FROM employee_assignments WHERE id = ?', [assignmentId]);

      logAuditEvent(req.user.id, 'DELETE_ASSIGNMENT', `Removed assignment #${assignmentId}`);

      return res.json({
        success: true,
        message: 'Assignment removed successfully.'
      });
    } catch (error) {
      console.error('[assignmentController.deleteAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to remove assignment.' });
    }
  }
};


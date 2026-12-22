import bcrypt from 'bcryptjs';
import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

export const employeeManagementController = {
  /**
   * Helper: Generate Next Sequential Employee ID (e.g. EMP-1031)
   */
  generateNextEmployeeId: () => {
    const lastEmp = query.get(`
      SELECT employee_id 
      FROM users 
      WHERE employee_id LIKE 'EMP-%' 
      ORDER BY id DESC 
      LIMIT 1
    `);
    
    if (!lastEmp || !lastEmp.employee_id) {
      return 'EMP-1001';
    }

    const match = lastEmp.employee_id.match(/EMP-(\d+)/);
    if (match) {
      const nextNum = parseInt(match[1], 10) + 1;
      return `EMP-${nextNum}`;
    }
    return `EMP-${Date.now().toString().slice(-4)}`;
  },

  /**
   * List Employees with Filters, Search, Sorting, and Pagination
   * Scoped by Role: Admin (all), Pod Lead (own pod only)
   */
  getEmployees: (req, res) => {
    try {
      const { 
        search = '', 
        podId, 
        status, 
        designation, 
        role,
        sortBy = 'name', 
        sortOrder = 'ASC',
        page = 1,
        limit = 10 
      } = req.query;

      const userRole = req.user.role;
      const userPodId = req.user.podId;

      let whereClauses = [];
      let params = [];

      // RBAC Pod Scoping: Pod Lead can ONLY see their own pod members
      if (userRole === 'POD_LEAD') {
        if (!userPodId) {
          return res.status(403).json({ success: false, message: 'You are not assigned to manage any active pod.' });
        }
        whereClauses.push('pm.pod_id = ?');
        params.push(userPodId);
        whereClauses.push('u.role_id IN (2, 3)');
      } else {
        // Admin: can filter by role, or defaults to all workforce (Employees + Pod Leads)
        if (role === 'EMPLOYEE') {
          whereClauses.push('u.role_id = 3');
        } else if (role === 'POD_LEAD') {
          whereClauses.push('u.role_id = 2');
        } else if (role === 'ADMIN') {
          whereClauses.push('u.role_id = 1');
        } else {
          // Default: all workforce (Employees + Pod Leads)
          whereClauses.push('u.role_id IN (2, 3)');
        }

        if (podId && podId !== 'ALL') {
          whereClauses.push('pm.pod_id = ?');
          params.push(parseInt(podId, 10));
        }
      }

      // Filter by Status (ACTIVE, INACTIVE, ON_LEAVE)
      if (status && status !== 'ALL') {
        whereClauses.push('u.status = ?');
        params.push(status.toUpperCase());
      }

      // Filter by Designation
      if (designation && designation !== 'ALL') {
        whereClauses.push('u.designation = ?');
        params.push(designation);
      }

      // Text Search across Name, Email, Employee ID, Phone, and Assigned Brand
      if (search && search.trim() !== '') {
        const searchTerm = `%${search.trim().toLowerCase()}%`;
        whereClauses.push(`(
          LOWER(u.name) LIKE ? OR 
          LOWER(u.email) LIKE ? OR 
          LOWER(COALESCE(u.employee_id, '')) LIKE ? OR 
          LOWER(COALESCE(u.phone, '')) LIKE ? OR
          LOWER(COALESCE(b.name, '')) LIKE ?
        )`);
        params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
      }

      const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

      // Count query for pagination & stats
      const countSql = `
        SELECT COUNT(DISTINCT u.id) AS total
        FROM users u
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN employee_assignments ea ON u.id = ea.user_id AND ea.is_primary = 1
        LEFT JOIN brands b ON ea.brand_id = b.id
        ${whereSql}
      `;
      const totalCount = query.get(countSql, params).total;

      // Dynamic Sorting
      const validSortCols = {
        name: 'u.name',
        employee_id: 'u.employee_id',
        joining_date: 'u.joining_date',
        status: 'u.status'
      };
      const sortColumn = validSortCols[sortBy] || 'u.name';
      const order = sortOrder.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

      // Pagination calculation
      const pageNum = Math.max(1, parseInt(page, 10));
      const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10)));
      const offset = (pageNum - 1) * limitNum;

      // Primary Data Query
      const employeesSql = `
        SELECT 
          u.id, 
          u.employee_id,
          u.name, 
          u.email, 
          u.phone,
          u.avatar_url,
          u.designation,
          u.department,
          u.employment_type,
          u.status,
          u.joining_date,
          u.work_location,
          ${userRole === 'ADMIN' ? 'u.admin_notes,' : ''}
          u.is_active, 
          u.created_at,
          u.updated_at,
          r.name AS role,
          r.id AS role_id,
          p.id AS pod_id,
          p.name AS pod_name,
          p.code AS pod_code,
          pm.is_lead,
          lead.name AS pod_lead_name,
          lead.email AS pod_lead_email,
          b.id AS primary_brand_id,
          b.name AS primary_brand_name,
          b.code AS primary_brand_code,
          pr.id AS primary_process_id,
          pr.name AS primary_process_name,
          pr.code AS primary_process_code,
          ea.assignment_type
        FROM users u
        JOIN roles r ON u.role_id = r.id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods p ON pm.pod_id = p.id
        LEFT JOIN users lead ON p.lead_id = lead.id
        LEFT JOIN employee_assignments ea ON u.id = ea.user_id AND ea.is_primary = 1
        LEFT JOIN brands b ON ea.brand_id = b.id
        LEFT JOIN processes pr ON ea.process_id = pr.id
        ${whereSql}
        GROUP BY u.id
        ORDER BY ${sortColumn} ${order}
        LIMIT ? OFFSET ?
      `;

      const employees = query.all(employeesSql, [...params, limitNum, offset]);

      // Summary Statistics (Calculated from actual database records)
      const statsBaseWhere = userRole === 'POD_LEAD' ? 'WHERE u.role_id IN (2, 3) AND pm.pod_id = ?' : 'WHERE u.role_id IN (2, 3)';
      const statsParams = userRole === 'POD_LEAD' ? [userPodId] : [];

      const statsSql = `
        SELECT 
          COUNT(DISTINCT u.id) AS total,
          SUM(CASE WHEN u.status = 'ACTIVE' THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN u.status = 'INACTIVE' THEN 1 ELSE 0 END) AS inactive,
          SUM(CASE WHEN u.status = 'ON_LEAVE' THEN 1 ELSE 0 END) AS onLeave
        FROM users u
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        ${statsBaseWhere}
      `;
      const statsResult = query.get(statsSql, statsParams) || {};

      return res.json({
        success: true,
        employees,
        stats: {
          totalEmployees: statsResult.total || 0,
          activeEmployees: statsResult.active || 0,
          inactiveEmployees: statsResult.inactive || 0,
          onLeaveEmployees: statsResult.onLeave || 0
        },
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalCount,
          totalPages: Math.ceil(totalCount / limitNum) || 1
        }
      });
    } catch (error) {
      console.error('[GetEmployees Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve employees directory.' });
    }
  },

  /**
   * Get Detailed Employee Profile with Full Relational Assignments, Roster & Leaves
   */
  getEmployeeById: (req, res) => {
    try {
      const { id } = req.params;
      const targetUserId = parseInt(id, 10);
      const userRole = req.user.role;
      const userPodId = req.user.podId;

      // 1. Fetch Core Employee Record
      const employee = query.get(`
        SELECT 
          u.id, 
          u.employee_id,
          u.name, 
          u.email, 
          u.phone,
          u.avatar_url,
          u.designation,
          u.department,
          u.employment_type,
          u.status,
          u.joining_date,
          u.work_location,
          ${userRole === 'ADMIN' ? 'u.admin_notes,' : ''}
          u.is_active, 
          u.created_at,
          u.updated_at,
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
      `, [targetUserId]);

      if (!employee) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      // 2. Strict RBAC Enforcement
      if (userRole === 'EMPLOYEE' && req.user.id !== targetUserId) {
        return res.status(403).json({ success: false, message: 'Access denied: You can only view your own employee profile.' });
      }

      if (userRole === 'POD_LEAD') {
        if (!employee.pod_id || employee.pod_id !== userPodId) {
          return res.status(403).json({ success: false, message: 'Access denied: This employee is not a member of your assigned pod.' });
        }
      }

      // 3. Fetch Brand & Process Assignments (Relational table)
      const assignments = query.all(`
        SELECT 
          ea.id,
          ea.brand_id,
          b.name AS brand_name,
          b.code AS brand_code,
          b.operating_calendar,
          ea.process_id,
          pr.name AS process_name,
          pr.code AS process_code,
          ea.assignment_type,
          ea.is_primary,
          ea.start_date,
          ea.end_date,
          ea.status,
          ea.created_at
        FROM employee_assignments ea
        JOIN brands b ON ea.brand_id = b.id
        JOIN processes pr ON ea.process_id = pr.id
        WHERE ea.user_id = ?
        ORDER BY ea.is_primary DESC, ea.id ASC
      `, [targetUserId]);

      // 4. Fetch Recent Roster Shift Summary (Nov 2026)
      const recentRoster = query.all(`
        SELECT 
          rs.id,
          rs.date,
          rs.shift_type,
          rs.status,
          b.name AS brand_name,
          b.code AS brand_code,
          pr.code AS process_code
        FROM roster_schedules rs
        JOIN brands b ON rs.brand_id = b.id
        JOIN processes pr ON rs.process_id = pr.id
        WHERE rs.user_id = ?
        ORDER BY rs.date ASC
        LIMIT 15
      `, [targetUserId]);

      // 5. Fetch Leave Request History
      const leaveHistory = query.all(`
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
        LIMIT 10
      `, [targetUserId]);

      // 6. Fetch Relevant Audit Logs (Admin only - optional)
      let auditHistory = [];
      if (userRole === 'ADMIN') {
        try {
          auditHistory = query.all(`
            SELECT 
              al.id, 
              al.action, 
              al.details, 
              al.created_at, 
              actor.name AS actor_name, 
              actor.email AS actor_email
            FROM audit_logs al
            LEFT JOIN users actor ON al.user_id = actor.id
            WHERE al.entity_id = ? AND al.entity_type = 'USERS'
            ORDER BY al.created_at DESC
            LIMIT 10
          `, [targetUserId]);
        } catch (e) {
          auditHistory = [];
        }
      }

      return res.json({
        success: true,
        employee: {
          ...employee,
          assignments,
          recentRoster,
          leaveHistory,
          auditHistory
        }
      });
    } catch (error) {
      console.error('[GetEmployeeById Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve employee profile.' });
    }
  },

  /**
   * Create New Employee Account & Assignments (Admin Only)
   */
  createEmployee: (req, res) => {
    try {
      const {
        name,
        email,
        phone,
        employeeId,
        role = 'EMPLOYEE',
        roleId,
        designation,
        department = 'Operations',
        employmentType = 'FULL_TIME',
        status = 'ACTIVE',
        joiningDate,
        workLocation = 'Headquarters / Hybrid',
        adminNotes,
        podId,
        primaryBrandId,
        primaryProcessId,
        secondaryBrandId,
        secondaryProcessId,
        password
      } = req.body;

      // 1. Validation Requirements
      if (!name || name.trim() === '') {
        return res.status(400).json({ success: false, message: 'Employee full name is required.' });
      }

      if (!email || !email.includes('@')) {
        return res.status(400).json({ success: false, message: 'A valid corporate email address is required.' });
      }

      if (!podId) {
        return res.status(400).json({ success: false, message: 'Please select an assigned operational pod.' });
      }

      // Determine target role (Pod Lead = 2, Employee = 3)
      const isPodLead = role === 'POD_LEAD' || roleId === 2 || role === '2';
      const targetRoleId = isPodLead ? 2 : 3;

      if (!isPodLead && (!primaryBrandId || !primaryProcessId)) {
        return res.status(400).json({ success: false, message: 'Primary brand and primary operational process must be configured.' });
      }

      // Check Email Uniqueness
      const existingEmail = query.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', [email.trim()]);
      if (existingEmail) {
        return res.status(400).json({ success: false, message: `An employee account with email '${email.trim()}' already exists.` });
      }

      // Generate or Validate Employee ID
      let finalEmpId = employeeId ? employeeId.trim().toUpperCase() : employeeManagementController.generateNextEmployeeId();
      const existingEmpId = query.get('SELECT id FROM users WHERE UPPER(employee_id) = UPPER(?)', [finalEmpId]);
      if (existingEmpId) {
        finalEmpId = employeeManagementController.generateNextEmployeeId();
      }

      // Validate Target Pod Exists
      const targetPod = query.get('SELECT id, name FROM pods WHERE id = ?', [podId]);
      if (!targetPod) {
        return res.status(400).json({ success: false, message: 'The selected operational pod does not exist.' });
      }

      const finalDesignation = designation && designation.trim() !== ''
        ? designation.trim()
        : (isPodLead ? 'Pod Lead / Supervisor' : 'Customer Experience Specialist');

      // Hash Password (Defaults to PodLead123! or Employee123! if not provided)
      const defaultPassword = isPodLead ? 'PodLead123!' : 'Employee123!';
      const rawPassword = password && password.trim() !== '' ? password.trim() : defaultPassword;
      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(rawPassword, salt);

      const isActiveNum = status === 'INACTIVE' ? 0 : 1;
      const finalJoiningDate = joiningDate || new Date().toISOString().split('T')[0];

      // Insert User Core Record
      const userResult = query.run(`
        INSERT INTO users (
          employee_id, name, email, password_hash, role_id, phone,
          designation, department, employment_type, status, joining_date, work_location, admin_notes, is_active
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        finalEmpId, name.trim(), email.trim(), passwordHash, targetRoleId, phone ? phone.trim() : null,
        finalDesignation, department.trim(), employmentType, status, finalJoiningDate, workLocation.trim(),
        adminNotes ? adminNotes.trim() : null, isActiveNum
      ]);

      const newUserId = userResult.lastInsertRowid;

      // Assign to Pod Membership
      query.run(`
        INSERT INTO pod_memberships (pod_id, user_id, is_lead)
        VALUES (?, ?, ?)
      `, [podId, newUserId, isPodLead ? 1 : 0]);

      // If Pod Lead, link to pods table lead_id
      if (isPodLead) {
        query.run(`UPDATE pods SET lead_id = ? WHERE id = ?`, [newUserId, podId]);
      }

      // Resolve process ID safely to prevent foreign key errors
      const resolveProcessId = (inputProcId, brandId) => {
        if (!inputProcId) return null;
        const exists = query.get('SELECT id FROM processes WHERE id = ?', [inputProcId]);
        if (exists) return exists.id;
        const bp = query.get('SELECT process_id FROM brand_processes WHERE brand_id = ? LIMIT 1', [brandId]);
        if (bp) return bp.process_id;
        const first = query.get('SELECT id FROM processes LIMIT 1');
        return first ? first.id : null;
      };

      // Assign Primary Brand & Process if provided (optional for Pod Leads)
      const validPrimaryProcId = resolveProcessId(primaryProcessId, primaryBrandId);
      if (primaryBrandId && validPrimaryProcId && (!isPodLead || (primaryBrandId && primaryProcessId))) {
        query.run(`
          INSERT INTO employee_assignments (user_id, brand_id, process_id, assignment_type, is_primary, start_date, status)
          VALUES (?, ?, ?, 'DEDICATED', 1, ?, 'ACTIVE')
        `, [newUserId, primaryBrandId, validPrimaryProcId, finalJoiningDate]);
      }

      // Assign Secondary Brand & Process if specified
      const validSecProcId = resolveProcessId(secondaryProcessId, secondaryBrandId);
      if (secondaryBrandId && validSecProcId) {
        query.run(`
          INSERT INTO employee_assignments (user_id, brand_id, process_id, assignment_type, is_primary, start_date, status)
          VALUES (?, ?, ?, 'SHARED', 0, ?, 'ACTIVE')
        `, [newUserId, secondaryBrandId, validSecProcId, finalJoiningDate]);
      }

      // Log Audit Event
      logAuditEvent(
        req.user.id,
        isPodLead ? 'CREATE_POD_LEAD' : 'CREATE_EMPLOYEE',
        'USERS',
        newUserId,
        `Admin created ${isPodLead ? 'Pod Lead' : 'Employee'} ${finalEmpId} (${name.trim()}) in ${targetPod.name} (Status: ${status})`
      );

      return res.status(201).json({
        success: true,
        message: `${isPodLead ? 'Pod Lead' : 'Employee'} ${name.trim()} (${finalEmpId}) created successfully.`,
        employee: {
          id: newUserId,
          employeeId: finalEmpId,
          name: name.trim(),
          email: email.trim(),
          role: isPodLead ? 'POD_LEAD' : 'EMPLOYEE',
          roleId: targetRoleId,
          podId,
          status,
          initialPassword: rawPassword
        }
      });
    } catch (error) {
      console.error('[CreateEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create employee.' });
    }
  },

  /**
   * Edit Existing Employee Record
   */
  updateEmployee: (req, res) => {
    try {
      const { id } = req.params;
      const targetUserId = parseInt(id, 10);
      const userRole = req.user.role;
      const userPodId = req.user.podId;

      const employee = query.get('SELECT * FROM users WHERE id = ?', [targetUserId]);
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Employee record not found.' });
      }

      // Pod Lead Permission Check
      if (userRole === 'POD_LEAD') {
        const podCheck = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ?', [targetUserId]);
        if (!podCheck || podCheck.pod_id !== userPodId) {
          return res.status(403).json({ success: false, message: 'Access denied: You can only edit employees in your assigned pod.' });
        }
      }

      const {
        name,
        phone,
        designation,
        department,
        employmentType,
        status,
        joiningDate,
        workLocation,
        adminNotes,
        podId,
        primaryBrandId,
        primaryProcessId,
        secondaryBrandId,
        secondaryProcessId
      } = req.body;

      const updatedName = name !== undefined ? name.trim() : employee.name;
      const updatedPhone = phone !== undefined ? phone.trim() : employee.phone;
      const updatedDesig = designation !== undefined ? designation.trim() : employee.designation;
      const updatedDept = department !== undefined ? department.trim() : employee.department;
      const updatedEmpType = employmentType !== undefined ? employmentType : employee.employment_type;
      const updatedStatus = status !== undefined ? status : employee.status;
      const updatedJoinDate = joiningDate !== undefined ? joiningDate : employee.joining_date;
      const updatedLoc = workLocation !== undefined ? workLocation.trim() : employee.work_location;
      const updatedNotes = adminNotes !== undefined ? adminNotes.trim() : employee.admin_notes;
      const isActiveNum = updatedStatus === 'INACTIVE' ? 0 : 1;

      // Update User table
      query.run(`
        UPDATE users
        SET 
          name = ?,
          phone = ?,
          designation = ?,
          department = ?,
          employment_type = ?,
          status = ?,
          joining_date = ?,
          work_location = ?,
          admin_notes = ?,
          is_active = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [
        updatedName, updatedPhone, updatedDesig, updatedDept, updatedEmpType,
        updatedStatus, updatedJoinDate, updatedLoc, updatedNotes, isActiveNum, targetUserId
      ]);

      // Check and update Pod assignment if Admin provided a new podId
      if (userRole === 'ADMIN' && podId !== undefined && podId !== null) {
        const currentPodMembership = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ?', [targetUserId]);
        if (!currentPodMembership || currentPodMembership.pod_id !== parseInt(podId, 10)) {
          query.run('DELETE FROM pod_memberships WHERE user_id = ?', [targetUserId]);
          query.run('INSERT INTO pod_memberships (pod_id, user_id, is_lead) VALUES (?, ?, 0)', [podId, targetUserId]);
          
          logAuditEvent(
            req.user.id,
            'CHANGE_POD',
            'USERS',
            targetUserId,
            `Admin changed pod for ${employee.name} to Pod ID ${podId}`
          );
        }
      }

      // Update Primary Brand & Process if Admin provided
      if (userRole === 'ADMIN' && primaryBrandId && primaryProcessId) {
        query.run(`
          DELETE FROM employee_assignments 
          WHERE user_id = ? AND is_primary = 1
        `, [targetUserId]);

        query.run(`
          INSERT INTO employee_assignments (user_id, brand_id, process_id, assignment_type, is_primary, start_date, status)
          VALUES (?, ?, ?, 'DEDICATED', 1, ?, 'ACTIVE')
        `, [targetUserId, primaryBrandId, primaryProcessId, updatedJoinDate]);
      }

      // Update Secondary Brand & Process if provided
      if (userRole === 'ADMIN' && secondaryBrandId !== undefined) {
        query.run(`
          DELETE FROM employee_assignments 
          WHERE user_id = ? AND is_primary = 0
        `, [targetUserId]);

        if (secondaryBrandId && secondaryProcessId) {
          query.run(`
            INSERT INTO employee_assignments (user_id, brand_id, process_id, assignment_type, is_primary, start_date, status)
            VALUES (?, ?, ?, 'SHARED', 0, ?, 'ACTIVE')
          `, [targetUserId, secondaryBrandId, secondaryProcessId, updatedJoinDate]);
        }
      }

      logAuditEvent(
        req.user.id,
        'UPDATE_EMPLOYEE',
        'USERS',
        targetUserId,
        `${req.user.role} updated profile details for ${updatedName} (Status: ${updatedStatus})`
      );

      return res.json({
        success: true,
        message: 'Employee updated successfully.'
      });
    } catch (error) {
      console.error('[UpdateEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update employee.' });
    }
  },

  /**
   * Update / Toggle Employee Status (ACTIVE, INACTIVE, ON_LEAVE)
   * Preserves historical roster and assignment records
   */
  updateEmployeeStatus: (req, res) => {
    try {
      const { id } = req.params;
      const targetUserId = parseInt(id, 10);
      const { status } = req.body;

      if (!['ACTIVE', 'INACTIVE', 'ON_LEAVE'].includes(status)) {
        return res.status(400).json({ success: false, message: "Status must be 'ACTIVE', 'INACTIVE', or 'ON_LEAVE'." });
      }

      const user = query.get('SELECT name, status FROM users WHERE id = ?', [targetUserId]);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      const isActiveNum = status === 'INACTIVE' ? 0 : 1;

      query.run(`
        UPDATE users 
        SET status = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `, [status, isActiveNum, targetUserId]);

      logAuditEvent(
        req.user.id,
        status === 'INACTIVE' ? 'DEACTIVATE_EMPLOYEE' : 'UPDATE_STATUS',
        'USERS',
        targetUserId,
        `Status changed from ${user.status} to ${status} for ${user.name}`
      );

      return res.json({
        success: true,
        message: `Employee status successfully set to ${status}.`
      });
    } catch (error) {
      console.error('[UpdateEmployeeStatus Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update employee status.' });
    }
  },

  /**
   * Sub-resource: List Employee Assignments
   */
  getAssignments: (req, res) => {
    try {
      const { id } = req.params;
      const assignments = query.all(`
        SELECT 
          ea.id,
          ea.brand_id,
          b.name AS brand_name,
          b.code AS brand_code,
          ea.process_id,
          pr.name AS process_name,
          pr.code AS process_code,
          ea.assignment_type,
          ea.is_primary,
          ea.start_date,
          ea.end_date,
          ea.status
        FROM employee_assignments ea
        JOIN brands b ON ea.brand_id = b.id
        JOIN processes pr ON ea.process_id = pr.id
        WHERE ea.user_id = ?
        ORDER BY ea.is_primary DESC, ea.id ASC
      `, [id]);

      return res.json({ success: true, assignments });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Failed to retrieve assignments.' });
    }
  },

  /**
   * Sub-resource: Add New Brand & Process Assignment
   */
  addAssignment: (req, res) => {
    try {
      const { id } = req.params;
      const { brandId, processId, assignmentType = 'DEDICATED', isPrimary = 0, startDate } = req.body;

      if (!brandId || !processId) {
        return res.status(400).json({ success: false, message: 'Brand ID and Process ID are required.' });
      }

      // If this assignment is marked primary, demote existing primary assignments
      if (isPrimary === 1) {
        query.run('UPDATE employee_assignments SET is_primary = 0 WHERE user_id = ?', [id]);
      }

      const result = query.run(`
        INSERT INTO employee_assignments (user_id, brand_id, process_id, assignment_type, is_primary, start_date, status)
        VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
      `, [id, brandId, processId, assignmentType, isPrimary ? 1 : 0, startDate || new Date().toISOString().split('T')[0]]);

      logAuditEvent(req.user.id, 'ADD_ASSIGNMENT', 'USERS', id, `Added brand assignment (Brand ${brandId}, Process ${processId})`);

      return res.status(201).json({
        success: true,
        message: 'Assignment added successfully.',
        assignmentId: result.lastInsertRowid
      });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Failed to create assignment.' });
    }
  },

  /**
   * Sub-resource: Update Assignment
   */
  updateAssignment: (req, res) => {
    try {
      const { id, assignmentId } = req.params;
      const { assignmentType, isPrimary, status, endDate } = req.body;

      const existing = query.get('SELECT * FROM employee_assignments WHERE id = ? AND user_id = ?', [assignmentId, id]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Assignment not found.' });
      }

      if (isPrimary === 1) {
        query.run('UPDATE employee_assignments SET is_primary = 0 WHERE user_id = ?', [id]);
      }

      query.run(`
        UPDATE employee_assignments
        SET 
          assignment_type = COALESCE(?, assignment_type),
          is_primary = COALESCE(?, is_primary),
          status = COALESCE(?, status),
          end_date = COALESCE(?, end_date)
        WHERE id = ?
      `, [assignmentType, isPrimary !== undefined ? (isPrimary ? 1 : 0) : null, status, endDate, assignmentId]);

      logAuditEvent(req.user.id, 'UPDATE_ASSIGNMENT', 'USERS', id, `Updated assignment ${assignmentId}`);

      return res.json({ success: true, message: 'Assignment updated successfully.' });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Failed to update assignment.' });
    }
  },

  /**
   * Sub-resource: Deactivate / Delete Secondary Assignment
   */
  deleteAssignment: (req, res) => {
    try {
      const { id, assignmentId } = req.params;
      const existing = query.get('SELECT * FROM employee_assignments WHERE id = ? AND user_id = ?', [assignmentId, id]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Assignment not found.' });
      }

      if (existing.is_primary === 1) {
        return res.status(400).json({ success: false, message: 'Cannot delete primary assignment. Please assign another primary first.' });
      }

      query.run('DELETE FROM employee_assignments WHERE id = ?', [assignmentId]);
      logAuditEvent(req.user.id, 'DELETE_ASSIGNMENT', 'USERS', id, `Deleted secondary assignment ${assignmentId}`);

      return res.json({ success: true, message: 'Assignment removed successfully.' });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Failed to remove assignment.' });
    }
  }
};


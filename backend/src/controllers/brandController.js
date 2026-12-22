import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

export const brandController = {
  /**
   * List Brands with Search, Status Filtering, Sorting, and Pagination
   * Includes process count and assigned employee count
   */
  getBrands: (req, res) => {
    try {
      const {
        search = '',
        status,
        sortBy = 'name',
        sortOrder = 'ASC',
        page = 1,
        limit = 10
      } = req.query;

      const userRole = req.user.role;
      const userPodId = req.user.podId;
      const userId = req.user.id;

      let whereClauses = [];
      let params = [];

      // RBAC Scoping:
      // Only restrict to assigned brands if explicitly requested by query parameter (e.g. assignedOnly=true)
      // Admins and Brand Directory catalog view the full organization brand catalog
      if (req.query.assignedOnly === 'true' && userRole === 'EMPLOYEE') {
        whereClauses.push(`b.id IN (
          SELECT DISTINCT brand_id 
          FROM employee_assignments 
          WHERE user_id = ? AND status = 'ACTIVE'
        )`);
        params.push(userId);
      }
      // Pod Lead: can view brands assigned to members of their pod if explicitly scoped
      else if (userRole === 'POD_LEAD' && req.query.podOnly === 'true') {
        whereClauses.push(`b.id IN (
          SELECT DISTINCT ea.brand_id
          FROM employee_assignments ea
          JOIN pod_memberships pm ON ea.user_id = pm.user_id
          WHERE pm.pod_id = ? AND ea.status = 'ACTIVE'
        )`);
        params.push(userPodId);
      }

      // Search by brand name or code
      if (search && search.trim()) {
        const searchTerm = `%${search.trim()}%`;
        whereClauses.push('(b.name LIKE ? OR b.code LIKE ? OR b.description LIKE ?)');
        params.push(searchTerm, searchTerm, searchTerm);
      }

      // Filter by status (ACTIVE / INACTIVE)
      if (status && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        whereClauses.push('b.status = ?');
        params.push(status.toUpperCase());
      }

      const whereSQL = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

      // Count total matching brands
      const countRow = query.get(`
        SELECT COUNT(*) as total
        FROM brands b
        ${whereSQL}
      `, params);
      const total = countRow ? countRow.total : 0;

      // Safe sorting whitelist
      const validSortColumns = {
        name: 'b.name',
        code: 'b.code',
        created_at: 'b.created_at',
        status: 'b.status'
      };
      const sortColumn = validSortColumns[sortBy.toLowerCase()] || 'b.name';
      const order = sortOrder.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

      const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
      const limitVal = parseInt(limit, 10);

      const brands = query.all(`
        SELECT 
          b.id,
          b.name,
          b.code,
          b.description,
          b.operating_calendar,
          b.allocation_type,
          b.sla_target,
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
          (
            SELECT COUNT(DISTINCT ea.user_id) 
            FROM employee_assignments ea 
            WHERE ea.brand_id = b.id AND ea.status = 'ACTIVE'
          ) AS assigned_employee_count,
          (
            SELECT COUNT(DISTINCT ea.user_id) 
            FROM employee_assignments ea 
            WHERE ea.brand_id = b.id AND ea.status = 'ACTIVE'
          ) AS assigned_staff_count
        FROM brands b
        ${whereSQL}
        ORDER BY ${sortColumn} ${order}
        LIMIT ? OFFSET ?
      `, [...params, limitVal, offset]);

      return res.json({
        success: true,
        brands,
        pagination: {
          total,
          page: parseInt(page, 10),
          limit: limitVal,
          totalPages: Math.ceil(total / limitVal) || 1
        }
      });
    } catch (error) {
      console.error('[brandController.getBrands Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve brands catalog.' });
    }
  },

  /**
   * Get Single Brand Details by ID
   * Includes configured processes, staffing summaries, and assigned employees
   */
  getBrandById: (req, res) => {
    try {
      const brandId = parseInt(req.params.id, 10);
      if (!brandId) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      const brand = query.get(`
        SELECT 
          b.id,
          b.name,
          b.code,
          b.description,
          b.contact_email,
          b.contact_phone,
          b.status,
          b.created_at,
          b.updated_at
        FROM brands b
        WHERE b.id = ?
      `, [brandId]);

      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }

      // Check RBAC access for non-admins
      if (req.user.role === 'EMPLOYEE') {
        const assigned = query.get(`
          SELECT id FROM employee_assignments 
          WHERE user_id = ? AND brand_id = ? AND status = 'ACTIVE'
        `, [req.user.id, brandId]);
        if (!assigned) {
          return res.status(403).json({ success: false, message: 'You do not have access to view this brand.' });
        }
      }

      // Configured processes under this brand
      const processes = query.all(`
        SELECT 
          bp.id AS brand_process_id,
          p.id AS process_id,
          p.name AS process_name,
          p.code AS process_code,
          p.description AS process_description,
          bp.status,
          bp.operating_hours,
          bp.min_staffing,
          bp.target_staffing,
          bp.max_staffing,
          bp.continuous_coverage,
          bp.calendar_type,
          bp.notes,
          (
            SELECT COUNT(*) 
            FROM operating_schedules os 
            WHERE os.brand_process_id = bp.id AND os.is_open = 1
          ) AS open_days_per_week,
          (
            SELECT COUNT(DISTINCT ea.user_id) 
            FROM employee_assignments ea 
            WHERE ea.brand_id = bp.brand_id AND ea.process_id = bp.process_id AND ea.status = 'ACTIVE'
          ) AS assigned_staff_count
        FROM brand_processes bp
        JOIN processes p ON bp.process_id = p.id
        WHERE bp.brand_id = ?
        ORDER BY p.name ASC
      `, [brandId]);

      // Currently assigned employees
      const assignedEmployees = query.all(`
        SELECT 
          ea.id AS assignment_id,
          u.id AS user_id,
          u.employee_id,
          u.name,
          u.email,
          p.name AS process_name,
          p.code AS process_code,
          ea.assignment_type,
          ea.is_primary,
          ea.start_date,
          ea.end_date,
          ea.status AS assignment_status
        FROM employee_assignments ea
        JOIN users u ON ea.user_id = u.id
        JOIN processes p ON ea.process_id = p.id
        WHERE ea.brand_id = ? AND ea.status = 'ACTIVE'
        ORDER BY u.name ASC
      `, [brandId]);

      return res.json({
        success: true,
        brand: {
          ...brand,
          processes,
          assignedEmployees,
          process_count: processes.length,
          assigned_employee_count: new Set(assignedEmployees.map(e => e.user_id)).size
        }
      });
    } catch (error) {
      console.error('[brandController.getBrandById Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve brand details.' });
    }
  },

  /**
   * Create New Brand
   * Admin only
   */
  createBrand: (req, res) => {
    try {
      const {
        name,
        code,
        description = '',
        contact_email = null,
        contact_phone = null,
        operating_calendar = 'CUSTOM_SCHEDULE',
        allocation_type = 'DEDICATED',
        sla_target = 100.0,
        status = 'ACTIVE'
      } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({ success: false, message: 'Brand name is required.' });
      }

      if (!code || !code.trim()) {
        return res.status(400).json({ success: false, message: 'Brand code is required.' });
      }

      const cleanCode = code.trim().toUpperCase();
      const cleanName = name.trim();

      // Check unique name and code constraint
      const existingCode = query.get('SELECT id, name FROM brands WHERE UPPER(code) = ?', [cleanCode]);
      if (existingCode) {
        return res.status(400).json({
          success: false,
          message: `Brand code '${cleanCode}' is already in use by '${existingCode.name}'. Please choose a unique code.`
        });
      }

      const existingName = query.get('SELECT id FROM brands WHERE LOWER(name) = LOWER(?)', [cleanName]);
      if (existingName) {
        return res.status(400).json({
          success: false,
          message: `Brand name '${cleanName}' is already in use. Please choose a distinct name.`
        });
      }

      // Validate email format if provided
      if (contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact_email.trim())) {
        return res.status(400).json({ success: false, message: 'Please provide a valid contact email address.' });
      }

      const result = query.run(`
        INSERT INTO brands (name, code, operating_calendar, allocation_type, sla_target, description, contact_email, contact_phone, status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `, [
        cleanName,
        cleanCode,
        operating_calendar || 'CUSTOM_SCHEDULE',
        allocation_type || 'DEDICATED',
        parseFloat(sla_target) || 100.0,
        description ? description.trim() : '',
        contact_email ? contact_email.trim() : null,
        contact_phone ? contact_phone.trim() : null,
        status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'
      ]);

      const newBrand = query.get('SELECT * FROM brands WHERE id = ?', [result.lastInsertRowid]);

      // Auto-attach all active processes to this new brand so brand assignments and rosters work out of the box
      try {
        const catalogProcesses = query.all('SELECT id FROM processes');
        for (const proc of catalogProcesses) {
          query.run(`
            INSERT OR IGNORE INTO brand_processes (
              brand_id, process_id, status, min_staffing, target_staffing
            ) VALUES (?, ?, 'ACTIVE', 1, 1)
          `, [result.lastInsertRowid, proc.id]);
        }
      } catch (attErr) {
        console.error('[brandController.createBrand auto-attach error]', attErr);
      }

      logAuditEvent(req.user.id, 'CREATE_BRAND', `Created brand '${cleanName}' with code '${cleanCode}'`);

      return res.status(201).json({
        success: true,
        message: `Brand '${cleanName}' created successfully.`,
        brand: newBrand
      });
    } catch (error) {
      console.error('[brandController.createBrand Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create brand.' });
    }
  },

  /**
   * Update Brand Details
   * Admin only
   */
  updateBrand: (req, res) => {
    try {
      const brandId = parseInt(req.params.id, 10);
      if (!brandId) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      const brand = query.get('SELECT * FROM brands WHERE id = ?', [brandId]);
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }

      const {
        name,
        code,
        description,
        contact_email,
        contact_phone,
        status
      } = req.body;

      let cleanName = name !== undefined ? name.trim() : brand.name;
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Brand name cannot be empty.' });
      }

      let cleanCode = code !== undefined ? code.trim().toUpperCase() : brand.code;
      if (!cleanCode) {
        return res.status(400).json({ success: false, message: 'Brand code cannot be empty.' });
      }

      // Check duplicate code if changed
      if (cleanCode !== brand.code) {
        const conflict = query.get('SELECT id FROM brands WHERE UPPER(code) = ? AND id != ?', [cleanCode, brandId]);
        if (conflict) {
          return res.status(400).json({
            success: false,
            message: `Brand code '${cleanCode}' is already in use by another brand.`
          });
        }
      }

      // Email validation if updated
      const finalEmail = contact_email !== undefined ? (contact_email ? contact_email.trim() : null) : brand.contact_email;
      if (finalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(finalEmail)) {
        return res.status(400).json({ success: false, message: 'Please provide a valid contact email address.' });
      }

      const finalPhone = contact_phone !== undefined ? (contact_phone ? contact_phone.trim() : null) : brand.contact_phone;
      const finalDesc = description !== undefined ? (description ? description.trim() : '') : brand.description;
      const finalStatus = status !== undefined && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase()) ? status.toUpperCase() : brand.status;

      query.run(`
        UPDATE brands 
        SET name = ?, code = ?, description = ?, contact_email = ?, contact_phone = ?, status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [cleanName, cleanCode, finalDesc, finalEmail, finalPhone, finalStatus, brandId]);

      const updatedBrand = query.get('SELECT * FROM brands WHERE id = ?', [brandId]);

      logAuditEvent(req.user.id, 'UPDATE_BRAND', `Updated brand details for '${cleanName}' (ID: ${brandId})`);

      return res.json({
        success: true,
        message: `Brand '${cleanName}' updated successfully.`,
        brand: updatedBrand
      });
    } catch (error) {
      console.error('[brandController.updateBrand Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update brand.' });
    }
  },

  /**
   * Update Brand Status (Activate / Deactivate)
   * Safeguards historical employee assignments and roster records
   */
  updateBrandStatus: (req, res) => {
    try {
      const brandId = parseInt(req.params.id, 10);
      const { status } = req.body;

      if (!brandId) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      if (!status || !['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        return res.status(400).json({ success: false, message: "Status must be either 'ACTIVE' or 'INACTIVE'." });
      }

      const brand = query.get('SELECT * FROM brands WHERE id = ?', [brandId]);
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }

      const targetStatus = status.toUpperCase();

      // Check active employee assignments count for informational feedback
      const activeAssignments = query.get(`
        SELECT COUNT(*) as count 
        FROM employee_assignments 
        WHERE brand_id = ? AND status = 'ACTIVE'
      `, [brandId]).count;

      // Update status without deleting any historical records
      query.run(`
        UPDATE brands 
        SET status = ?, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `, [targetStatus, brandId]);

      logAuditEvent(
        req.user.id, 
        targetStatus === 'ACTIVE' ? 'ACTIVATE_BRAND' : 'DEACTIVATE_BRAND',
        `Changed status of brand '${brand.name}' (ID: ${brandId}) to ${targetStatus}`
      );

      return res.json({
        success: true,
        message: `Brand '${brand.name}' is now marked as ${targetStatus}. Historical records and employee assignments have been preserved.`,
        brand: {
          ...brand,
          status: targetStatus
        },
        activeAssignmentsCount: activeAssignments
      });
    } catch (error) {
      console.error('[brandController.updateBrandStatus Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update brand status.' });
    }
  }
};

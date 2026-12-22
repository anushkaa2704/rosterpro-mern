import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

export const processController = {
  /**
   * Get Master Process Catalog
   */
  getProcesses: (req, res) => {
    try {
      const processes = query.all(`
        SELECT 
          p.id,
          p.name,
          p.code,
          p.description,
          p.status,
          p.created_at,
          (
            SELECT COUNT(*) 
            FROM brand_processes bp 
            WHERE bp.process_id = p.id AND bp.status = 'ACTIVE'
          ) AS brand_count
        FROM processes p
        ORDER BY p.name ASC
      `);

      return res.json({
        success: true,
        processes
      });
    } catch (error) {
      console.error('[processController.getProcesses Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve processes catalog.' });
    }
  },

  /**
   * Create New Process in Master Catalog
   * Admin only
   */
  createCatalogProcess: (req, res) => {
    try {
      const { name, code, description = '' } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({ success: false, message: 'Process name is required.' });
      }

      if (!code || !code.trim()) {
        return res.status(400).json({ success: false, message: 'Process code is required.' });
      }

      const cleanCode = code.trim().toUpperCase();
      const cleanName = name.trim();

      const existing = query.get('SELECT id, name FROM processes WHERE UPPER(code) = ?', [cleanCode]);
      if (existing) {
        return res.status(400).json({
          success: false,
          message: `Process code '${cleanCode}' already exists in the catalog ('${existing.name}').`
        });
      }

      const result = query.run(`
        INSERT INTO processes (name, code, description, status)
        VALUES (?, ?, ?, 'ACTIVE')
      `, [cleanName, cleanCode, description.trim()]);

      const newProcess = query.get('SELECT * FROM processes WHERE id = ?', [result.lastInsertRowid]);

      logAuditEvent(req.user.id, 'CREATE_PROCESS_CATALOG', `Added '${cleanName}' (${cleanCode}) to process catalog`);

      return res.status(201).json({
        success: true,
        message: `Process '${cleanName}' added to catalog.`,
        process: newProcess
      });
    } catch (error) {
      console.error('[processController.createCatalogProcess Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create process.' });
    }
  },

  /**
   * Get Configured Processes for a Given Brand
   * Accessible by Admin, Pod Lead (pod-related), Employee (assigned)
   */
  getBrandProcesses: (req, res) => {
    try {
      const brandId = parseInt(req.params.brandId, 10);
      if (!brandId) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      const brand = query.get('SELECT id, name, code, status FROM brands WHERE id = ?', [brandId]);
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }

      // Check RBAC for Employee
      if (req.user.role === 'EMPLOYEE') {
        const assigned = query.get(`
          SELECT id FROM employee_assignments 
          WHERE user_id = ? AND brand_id = ? AND status = 'ACTIVE'
        `, [req.user.id, brandId]);
        if (!assigned) {
          return res.status(403).json({ success: false, message: 'You do not have access to view processes for this brand.' });
        }
      }

      const processes = query.all(`
        SELECT 
          bp.id AS brand_process_id,
          bp.id AS id,
          bp.brand_id,
          b.name AS brand_name,
          b.code AS brand_code,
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
          bp.created_at,
          bp.updated_at,
          (
            SELECT COUNT(*) 
            FROM operating_schedules os 
            WHERE os.brand_process_id = bp.id AND os.is_open = 1
          ) AS open_days_count,
          (
            SELECT COUNT(DISTINCT ea.user_id) 
            FROM employee_assignments ea 
            WHERE ea.brand_id = bp.brand_id AND ea.process_id = bp.process_id AND ea.status = 'ACTIVE'
          ) AS assigned_employee_count
        FROM brand_processes bp
        JOIN brands b ON bp.brand_id = b.id
        JOIN processes p ON bp.process_id = p.id
        WHERE bp.brand_id = ?
        ORDER BY p.name ASC
      `, [brandId]);

      return res.json({
        success: true,
        brand,
        processes
      });
    } catch (error) {
      console.error('[processController.getBrandProcesses Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve brand processes.' });
    }
  },

  /**
   * Add a Process to a Brand
   * Admin only
   */
  addProcessToBrand: (req, res) => {
    try {
      const brandId = parseInt(req.params.brandId, 10);
      if (!brandId) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      // 1. Verify Brand exists and is active
      const brand = query.get('SELECT id, name, code, status FROM brands WHERE id = ?', [brandId]);
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }
      if (brand.status !== 'ACTIVE') {
        return res.status(400).json({ success: false, message: `Brand '${brand.name}' is currently INACTIVE. Reactivate it first to configure processes.` });
      }

      const {
        processId,
        name,
        code,
        description = '',
        min_staffing = 1,
        target_staffing = 2,
        max_staffing = null,
        continuous_coverage = 0,
        operating_hours = '09:00 - 18:00',
        calendar_type = 'CUSTOM_WEEKLY',
        notes = ''
      } = req.body;

      // 2. Resolve or create Process
      let targetProcessId = processId ? parseInt(processId, 10) : null;

      if (!targetProcessId) {
        if (!name || !name.trim() || !code || !code.trim()) {
          return res.status(400).json({
            success: false,
            message: 'Please select an existing process from catalog or specify a name and unique code.'
          });
        }
        const cleanCode = code.trim().toUpperCase();
        let existingProc = query.get('SELECT id FROM processes WHERE UPPER(code) = ?', [cleanCode]);
        if (existingProc) {
          targetProcessId = existingProc.id;
        } else {
          const insertProc = query.run(`
            INSERT INTO processes (name, code, description, status)
            VALUES (?, ?, ?, 'ACTIVE')
          `, [name.trim(), cleanCode, description.trim()]);
          targetProcessId = insertProc.lastInsertRowid;
        }
      }

      const proc = query.get('SELECT id, name, code FROM processes WHERE id = ?', [targetProcessId]);
      if (!proc) {
        return res.status(404).json({ success: false, message: 'Specified process was not found in catalog.' });
      }

      // 3. Prevent duplicate process under this brand
      const duplicate = query.get(`
        SELECT id, status FROM brand_processes 
        WHERE brand_id = ? AND process_id = ?
      `, [brandId, targetProcessId]);

      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Process '${proc.name}' (${proc.code}) is already configured under brand '${brand.name}'.`
        });
      }

      // 4. Validate Staffing Requirements
      const minStaff = parseInt(min_staffing, 10);
      const targetStaff = parseInt(target_staffing, 10);
      const maxStaff = max_staffing !== null && max_staffing !== undefined && max_staffing !== '' ? parseInt(max_staffing, 10) : null;

      if (isNaN(minStaff) || minStaff < 0) {
        return res.status(400).json({ success: false, message: 'Minimum staffing must be a non-negative number.' });
      }

      if (isNaN(targetStaff) || targetStaff < minStaff) {
        return res.status(400).json({ success: false, message: 'Target staffing must be greater than or equal to minimum staffing.' });
      }

      if (maxStaff !== null) {
        if (isNaN(maxStaff) || maxStaff < targetStaff) {
          return res.status(400).json({ success: false, message: 'Maximum staffing cannot be less than target staffing.' });
        }
        if (minStaff > maxStaff) {
          return res.status(400).json({ success: false, message: 'Minimum staffing cannot be greater than maximum staffing.' });
        }
      }

      // 5. Insert brand_process
      const result = query.run(`
        INSERT INTO brand_processes (
          brand_id, process_id, status, operating_hours,
          min_staffing, target_staffing, max_staffing,
          continuous_coverage, calendar_type, notes, updated_at
        ) VALUES (?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `, [
        brandId,
        targetProcessId,
        operating_hours,
        minStaff,
        targetStaff,
        maxStaff,
        continuous_coverage ? 1 : 0,
        calendar_type || 'CUSTOM_WEEKLY',
        notes ? notes.trim() : ''
      ]);

      const brandProcessId = result.lastInsertRowid;

      const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

      // 6. Auto-generate default 7-day Operating Schedule (Mon-Sat open, Sun closed)
      for (let day = 0; day <= 6; day++) {
        const isOpen = day === 0 ? 0 : 1; // 0=Sunday closed by default
        query.run(`
          INSERT INTO operating_schedules (
            brand_process_id, day_of_week, day_name, is_open, open_time, close_time, required_staffing
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
          brandProcessId,
          day,
          DAY_NAMES[day],
          isOpen,
          isOpen ? '09:00' : '00:00',
          isOpen ? '18:00' : '00:00',
          isOpen ? minStaff : 0
        ]);
      }

      logAuditEvent(
        req.user.id,
        'ADD_BRAND_PROCESS',
        `Configured process '${proc.name}' under brand '${brand.name}' with default 6-day schedule and min staffing ${minStaff}`
      );

      const createdBP = query.get(`
        SELECT 
          bp.*,
          b.name AS brand_name,
          b.code AS brand_code,
          p.name AS process_name,
          p.code AS process_code
        FROM brand_processes bp
        JOIN brands b ON bp.brand_id = b.id
        JOIN processes p ON bp.process_id = p.id
        WHERE bp.id = ?
      `, [brandProcessId]);

      return res.status(201).json({
        success: true,
        message: `Process '${proc.name}' successfully configured for brand '${brand.name}'.`,
        brandProcess: createdBP
      });
    } catch (error) {
      console.error('[processController.addProcessToBrand Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to configure process for brand.' });
    }
  },

  /**
   * Update Process or BrandProcess Configuration & Staffing Requirements
   * Admin only
   */
  updateBrandProcess: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (!id) {
        return res.status(400).json({ success: false, message: 'Invalid ID specified.' });
      }

      // Check whether `id` is a brand_processes.id
      let bp = query.get('SELECT * FROM brand_processes WHERE id = ?', [id]);
      if (!bp) {
        return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });
      }

      const {
        min_staffing,
        target_staffing,
        max_staffing,
        continuous_coverage,
        operating_hours,
        calendar_type,
        notes,
        status
      } = req.body;

      let minStaff = min_staffing !== undefined ? parseInt(min_staffing, 10) : bp.min_staffing;
      let targetStaff = target_staffing !== undefined ? parseInt(target_staffing, 10) : bp.target_staffing;
      let maxStaff = max_staffing !== undefined ? (max_staffing !== null && max_staffing !== '' ? parseInt(max_staffing, 10) : null) : bp.max_staffing;

      if (isNaN(minStaff) || minStaff < 0) {
        return res.status(400).json({ success: false, message: 'Minimum staffing must be a non-negative number.' });
      }

      if (isNaN(targetStaff) || targetStaff < minStaff) {
        return res.status(400).json({ success: false, message: 'Target staffing must be greater than or equal to minimum staffing.' });
      }

      if (maxStaff !== null) {
        if (isNaN(maxStaff) || maxStaff < targetStaff) {
          return res.status(400).json({ success: false, message: 'Maximum staffing cannot be less than target staffing.' });
        }
        if (minStaff > maxStaff) {
          return res.status(400).json({ success: false, message: 'Minimum staffing cannot be greater than maximum staffing.' });
        }
      }

      const coverage = continuous_coverage !== undefined ? (continuous_coverage ? 1 : 0) : bp.continuous_coverage;
      const hours = operating_hours !== undefined ? operating_hours.trim() : bp.operating_hours;
      const calType = calendar_type !== undefined ? calendar_type.trim() : bp.calendar_type;
      const notesClean = notes !== undefined ? notes.trim() : bp.notes;
      const finalStatus = status !== undefined && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase()) ? status.toUpperCase() : bp.status;

      query.run(`
        UPDATE brand_processes
        SET 
          min_staffing = ?,
          target_staffing = ?,
          max_staffing = ?,
          continuous_coverage = ?,
          operating_hours = ?,
          calendar_type = ?,
          notes = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [minStaff, targetStaff, maxStaff, coverage, hours, calType, notesClean, finalStatus, id]);

      logAuditEvent(req.user.id, 'UPDATE_BRAND_PROCESS', `Updated configuration for brand process #${id}`);

      const updated = query.get(`
        SELECT 
          bp.*,
          b.name AS brand_name,
          b.code AS brand_code,
          p.name AS process_name,
          p.code AS process_code
        FROM brand_processes bp
        JOIN brands b ON bp.brand_id = b.id
        JOIN processes p ON bp.process_id = p.id
        WHERE bp.id = ?
      `, [id]);

      return res.json({
        success: true,
        message: 'Brand process configuration updated successfully.',
        brandProcess: updated
      });
    } catch (error) {
      console.error('[processController.updateBrandProcess Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update brand process.' });
    }
  },

  /**
   * Toggle Brand Process Status (ACTIVE / INACTIVE)
   * Admin only
   */
  updateBrandProcessStatus: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { status } = req.body;

      if (!id) {
        return res.status(400).json({ success: false, message: 'Invalid ID specified.' });
      }

      if (!status || !['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        return res.status(400).json({ success: false, message: "Status must be 'ACTIVE' or 'INACTIVE'." });
      }

      const bp = query.get('SELECT * FROM brand_processes WHERE id = ?', [id]);
      if (!bp) {
        return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });
      }

      const targetStatus = status.toUpperCase();
      query.run('UPDATE brand_processes SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [targetStatus, id]);

      logAuditEvent(
        req.user.id,
        'UPDATE_BRAND_PROCESS_STATUS',
        `Changed status of brand process #${id} to ${targetStatus}`
      );

      return res.json({
        success: true,
        message: `Brand process is now marked as ${targetStatus}.`,
        brandProcessId: id,
        status: targetStatus
      });
    } catch (error) {
      console.error('[processController.updateBrandProcessStatus Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update brand process status.' });
    }
  }
};

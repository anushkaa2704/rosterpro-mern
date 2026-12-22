import { query } from '../database/db.js';
import { rosterInputService } from '../services/roster/rosterInputService.js';
import { rosterGenerationService } from '../services/roster/rosterGenerationService.js';
import { rosterValidationService } from '../services/roster/rosterValidationService.js';
import { logAuditEvent } from '../middleware/rbac.js';

export const rosterController = {
  /**
   * Pre-generation Input Validation
   */
  preValidate: (req, res) => {
    try {
      const {
        month = new Date().toISOString().slice(0, 7),
        year = new Date().getFullYear(),
        scope = 'ORGANIZATION',
        scopeId = null
      } = req.body;

      const inputData = rosterInputService.fetchInputData({
        month,
        year: parseInt(year, 10),
        scope,
        scopeId: scopeId ? parseInt(scopeId, 10) : null
      });

      const validation = rosterInputService.preValidateInputs(inputData);

      return res.json({
        success: true,
        month,
        scope,
        validation
      });
    } catch (error) {
      console.error('[rosterController.preValidate Error]', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Generate Roster Draft
   */
  generateRoster: async (req, res) => {
    try {
      const {
        month,
        year,
        scope = 'ORGANIZATION',
        scopeId = null,
        changeNotes = 'Generated via Roster Engine'
      } = req.body;

      if (!month) {
        return res.status(400).json({ success: false, message: 'Month (YYYY-MM) is required.' });
      }

      const result = await rosterGenerationService.generateMonthlyRoster({
        month,
        year: year ? parseInt(year, 10) : parseInt(month.split('-')[0], 10),
        scope,
        scopeId: scopeId ? parseInt(scopeId, 10) : null,
        generatedBy: req.user.id,
        changeNotes
      });

      return res.status(201).json({
        success: true,
        message: `Roster draft generated successfully for ${month}.`,
        ...result
      });
    } catch (error) {
      console.error('[rosterController.generateRoster Error]', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Get list of rosters
   */
  getRosters: (req, res) => {
    try {
      const { month, scope, status } = req.query;

      let q = `
        SELECT 
          r.*,
          u_gen.name as generated_by_name,
          u_pub.name as published_by_name,
          rv.summary_json,
          (SELECT COUNT(*) FROM roster_assignments WHERE roster_id = r.id AND status != 'CANCELLED') as total_assignments
        FROM rosters r
        JOIN users u_gen ON u_gen.id = r.generated_by
        LEFT JOIN users u_pub ON u_pub.id = r.published_by
        LEFT JOIN roster_versions rv ON rv.roster_id = r.id AND rv.version_number = r.current_version
      `;
      let conditions = [];
      let params = [];

      if (month) {
        conditions.push('r.month = ?');
        params.push(month);
      }
      if (scope) {
        conditions.push('r.scope = ?');
        params.push(scope);
      }
      if (status) {
        conditions.push('r.status = ?');
        params.push(status);
      }

      if (conditions.length > 0) {
        q += ' WHERE ' + conditions.join(' AND ');
      }
      q += ' ORDER BY r.created_at DESC';

      const rosters = query.all(q, params).map(r => {
        let summary = null;
        try {
          if (r.summary_json) summary = JSON.parse(r.summary_json);
        } catch (e) {}
        return {
          ...r,
          summary
        };
      });

      return res.json({ success: true, count: rosters.length, rosters });
    } catch (error) {
      console.error('[rosterController.getRosters Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch rosters.' });
    }
  },

  /**
   * Get single roster detail by ID
   */
  getRosterById: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const roster = query.get(`
        SELECT 
          r.*,
          u_gen.name as generated_by_name,
          u_pub.name as published_by_name
        FROM rosters r
        JOIN users u_gen ON u_gen.id = r.generated_by
        LEFT JOIN users u_pub ON u_pub.id = r.published_by
        WHERE r.id = ?
      `, [id]);

      if (!roster) {
        return res.status(404).json({ success: false, message: 'Roster not found.' });
      }

      const versions = query.all(`
        SELECT 
          rv.*,
          u.name as created_by_name
        FROM roster_versions rv
        JOIN users u ON u.id = rv.created_by
        WHERE rv.roster_id = ?
        ORDER BY rv.version_number DESC
      `, [id]).map(v => {
        let summary = null;
        try {
          if (v.summary_json) summary = JSON.parse(v.summary_json);
        } catch (e) {}
        return {
          ...v,
          summary
        };
      });

      const currentVersion = versions.find(v => v.version_number === roster.current_version) || versions[0];

      return res.json({
        success: true,
        roster,
        currentVersion,
        versions
      });
    } catch (error) {
      console.error('[rosterController.getRosterById Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch roster details.' });
    }
  },

  /**
   * Get assignments for a roster
   */
  getRosterAssignments: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const {
        versionId,
        date,
        brandId,
        processId,
        podId,
        userId
      } = req.query;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = versionId ? parseInt(versionId, 10) : null;
      if (!targetVersionId) {
        const curVer = query.get('SELECT id FROM roster_versions WHERE roster_id = ? ORDER BY version_number DESC LIMIT 1', [id]);
        targetVersionId = curVer?.id;
      }

      let q = `
        SELECT 
          ra.id,
          ra.roster_id,
          ra.roster_version_id,
          ra.user_id,
          u.name as employee_name,
          u.name as user_name,
          u.employee_id,
          u.email as employee_email,
          COALESCE(ra.pod_id, pm.pod_id) as pod_id,
          COALESCE(p.name, pm_p.name, 'Unassigned') as pod_name,
          ra.brand_id,
          b.name as brand_name,
          b.code as brand_code,
          ra.process_id,
          pr.name as process_name,
          pr.code as process_code,
          ra.date,
          ra.shift_type,
          ra.start_time,
          ra.end_time,
          ra.source,
          ra.status
        FROM roster_assignments ra
        JOIN users u ON u.id = ra.user_id
        LEFT JOIN pods p ON p.id = ra.pod_id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods pm_p ON pm.pod_id = pm_p.id
        JOIN brands b ON b.id = ra.brand_id
        JOIN processes pr ON pr.id = ra.process_id
        WHERE ra.roster_id = ? AND ra.status != 'CANCELLED'
      `;
      let params = [id];

      if (targetVersionId) {
        q += ' AND ra.roster_version_id = ?';
        params.push(targetVersionId);
      }

      // RBAC Scoping
      if (req.user.role === 'EMPLOYEE') {
        q += ' AND ra.user_id = ?';
        params.push(req.user.id);
      } else if (req.user.role === 'POD_LEAD') {
        q += ' AND (ra.user_id = ? OR ra.pod_id = ?)';
        params.push(req.user.id, req.user.podId);
      }

      if (userId) {
        q += ' AND ra.user_id = ?';
        params.push(parseInt(userId, 10));
      }
      if (date) {
        q += ' AND ra.date = ?';
        params.push(date);
      }
      if (brandId) {
        q += ' AND ra.brand_id = ?';
        params.push(parseInt(brandId, 10));
      }
      if (processId) {
        q += ' AND ra.process_id = ?';
        params.push(parseInt(processId, 10));
      }
      if (podId) {
        q += ' AND ra.pod_id = ?';
        params.push(parseInt(podId, 10));
      }

      q += ' ORDER BY ra.date ASC, b.name ASC, u.name ASC';

      const assignments = query.all(q, params);

      return res.json({
        success: true,
        count: assignments.length,
        assignments
      });
    } catch (error) {
      console.error('[rosterController.getRosterAssignments Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch assignments.' });
    }
  },

  /**
   * Get coverage gaps for a roster
   */
  getRosterCoverage: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const versionId = req.query.versionId ? parseInt(req.query.versionId, 10) : null;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = versionId;
      if (!targetVersionId) {
        const curVer = query.get('SELECT id FROM roster_versions WHERE roster_id = ? AND version_number = ?', [id, roster.current_version]);
        targetVersionId = curVer?.id;
      }

      const gaps = query.all(`
        SELECT 
          rcg.*,
          b.name as brand_name,
          p.name as process_name
        FROM roster_coverage_gaps rcg
        JOIN brands b ON b.id = rcg.brand_id
        JOIN processes p ON p.id = rcg.process_id
        WHERE rcg.roster_version_id = ?
        ORDER BY rcg.date ASC, b.name ASC
      `, [targetVersionId]);

      const version = query.get('SELECT summary_json FROM roster_versions WHERE id = ?', [targetVersionId]);
      let summary = null;
      try {
        if (version?.summary_json) summary = JSON.parse(version.summary_json);
      } catch (e) {}

      return res.json({
        success: true,
        summary,
        gapsCount: gaps.length,
        gaps
      });
    } catch (error) {
      console.error('[rosterController.getRosterCoverage Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch coverage details.' });
    }
  },

  /**
   * Get conflicts for a roster
   */
  /**
   * Get conflicts for a roster (Phase 6 Enhanced Conflict Center data)
   */
  getRosterConflicts: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const versionId = req.query.versionId ? parseInt(req.query.versionId, 10) : null;
      const { category, severity, status } = req.query;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = versionId;
      if (!targetVersionId) {
        const curVer = query.get('SELECT id FROM roster_versions WHERE roster_id = ? AND version_number = ?', [id, roster.current_version]);
        targetVersionId = curVer?.id;
      }

      let sql = `
        SELECT 
          rc.*,
          u.name as employee_name,
          u.employee_id,
          pm.pod_id,
          p.name as pod_name,
          b.name as brand_name,
          b.code as brand_code,
          pr.name as process_name,
          pr.code as process_code
        FROM roster_conflicts rc
        LEFT JOIN users u ON u.id = rc.user_id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods p ON pm.pod_id = p.id
        LEFT JOIN brands b ON b.id = rc.brand_id
        LEFT JOIN processes pr ON pr.id = rc.process_id
        WHERE rc.roster_version_id = ?
      `;
      const params = [targetVersionId];

      // Pod Lead Scoping: only see conflicts of members in their pod
      if (req.user.role === 'POD_LEAD') {
        sql += ` AND pm.pod_id = ?`;
        params.push(req.user.podId);
      } else if (req.user.role === 'EMPLOYEE') {
        sql += ` AND rc.user_id = ?`;
        params.push(req.user.id);
      }

      if (severity && severity !== 'ALL') {
        sql += ` AND rc.severity = ?`;
        params.push(severity);
      }

      if (status && status !== 'ALL') {
        sql += ` AND (rc.status = ? OR (rc.status IS NULL AND ? = 'OPEN'))`;
        params.push(status, status);
      }

      sql += ` ORDER BY rc.severity DESC, rc.date ASC`;

      const rawConflicts = query.all(sql, params);

      // Enhance with categories and suggested resolutions
      const conflicts = rawConflicts.map(c => {
        let cat = 'CRITICAL';
        if (['LEAVE_OVERLAP', 'COMPOFF_OVERLAP', 'WEEKLY_OFF_OVERLAP', 'PENDING_LEAVE_RISK'].includes(c.conflict_type)) {
          cat = 'AVAILABILITY';
        } else if (['INVALID_ASSIGNMENT', 'DOUBLE_BOOKING', 'INACTIVE_USER'].includes(c.conflict_type)) {
          cat = 'ASSIGNMENT';
        } else if (['CLOSED_DAY_ASSIGNMENT'].includes(c.conflict_type)) {
          cat = 'CALENDAR';
        } else if (['UNDERSTAFFED'].includes(c.conflict_type)) {
          cat = 'STAFFING';
        }

        let suggestion = c.suggested_resolution;
        if (!suggestion) {
          switch (c.conflict_type) {
            case 'LEAVE_OVERLAP':
              suggestion = 'Replace employee with an eligible active specialist or remove assignment.';
              break;
            case 'WEEKLY_OFF_OVERLAP':
              suggestion = 'Reassign shift to another active specialist not scheduled on their weekly off.';
              break;
            case 'DOUBLE_BOOKING':
              suggestion = 'Remove duplicate shift assignment so specialist only works one shift per date.';
              break;
            case 'CLOSED_DAY_ASSIGNMENT':
              suggestion = 'Remove assignment as operating schedule specifies closed status.';
              break;
            case 'INVALID_ASSIGNMENT':
              suggestion = 'Verify active brand-process certification or assign qualified specialist.';
              break;
            case 'UNDERSTAFFED':
              suggestion = 'Assign an additional eligible specialist from available pod capacity to satisfy minimum staffing.';
              break;
            case 'PENDING_LEAVE_RISK':
              suggestion = 'Review and resolve pending leave application to secure scheduling certainty.';
              break;
            case 'EXCESSIVE_CONSECUTIVE_DAYS':
              suggestion = 'Rebalance shift to provide an off-day and prevent consecutive day fatigue.';
              break;
            default:
              suggestion = 'Review assignment and verify constraint compliance.';
          }
        }

        return {
          ...c,
          category: cat,
          suggested_resolution: suggestion,
          status: c.status || 'OPEN'
        };
      });

      // Filter by category if requested
      const filtered = category && category !== 'ALL'
        ? conflicts.filter(c => c.category === category || (category === 'CRITICAL' && c.severity === 'CRITICAL'))
        : conflicts;

      return res.json({
        success: true,
        totalConflicts: conflicts.length,
        hardViolations: conflicts.filter(c => c.severity === 'CRITICAL'),
        warnings: conflicts.filter(c => c.severity === 'WARNING'),
        suggestions: conflicts.filter(c => c.severity === 'SUGGESTION'),
        criticalCount: conflicts.filter(c => c.severity === 'CRITICAL').length,
        staffingCount: conflicts.filter(c => c.category === 'STAFFING').length,
        availabilityCount: conflicts.filter(c => c.category === 'AVAILABILITY').length,
        assignmentCount: conflicts.filter(c => c.category === 'ASSIGNMENT').length,
        calendarCount: conflicts.filter(c => c.category === 'CALENDAR').length,
        conflicts: filtered
      });
    } catch (error) {
      console.error('[rosterController.getRosterConflicts Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch conflicts.' });
    }
  },

  /**
   * Resolve a Conflict (Phase 6 Human Control)
   */
  resolveConflict: (req, res) => {
    try {
      const conflictId = parseInt(req.params.conflictId, 10);
      const { notes = 'Resolved by administrator' } = req.body;

      const conflict = query.get('SELECT * FROM roster_conflicts WHERE id = ?', [conflictId]);
      if (!conflict) return res.status(404).json({ success: false, message: 'Conflict record not found.' });

      query.run(`
        UPDATE roster_conflicts 
        SET status = 'RESOLVED',
            resolution_notes = ?,
            resolved_by = ?,
            resolved_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [notes, req.user.id, conflictId]);

      logAuditEvent(
        req.user.id,
        'RESOLVE_CONFLICT',
        'ROSTER_CONFLICT',
        conflictId,
        `Resolved conflict #${conflictId} (${conflict.conflict_type}) on ${conflict.date}: ${notes}`,
        'OPEN',
        'RESOLVED',
        notes
      );

      return res.json({ success: true, message: 'Conflict marked as resolved.' });
    } catch (error) {
      console.error('[rosterController.resolveConflict Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to resolve conflict.' });
    }
  },

  /**
   * Dismiss a Warning Conflict (Phase 6)
   */
  dismissConflict: (req, res) => {
    try {
      const conflictId = parseInt(req.params.conflictId, 10);
      const { notes = 'Acknowledged and dismissed' } = req.body;

      const conflict = query.get('SELECT * FROM roster_conflicts WHERE id = ?', [conflictId]);
      if (!conflict) return res.status(404).json({ success: false, message: 'Conflict record not found.' });

      if (conflict.severity === 'CRITICAL') {
        return res.status(400).json({
          success: false,
          message: 'Critical hard violations cannot be dismissed. They must be resolved through schedule modification or employee swap.'
        });
      }

      query.run(`
        UPDATE roster_conflicts 
        SET status = 'DISMISSED',
            resolution_notes = ?,
            resolved_by = ?,
            resolved_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [notes, req.user.id, conflictId]);

      logAuditEvent(
        req.user.id,
        'DISMISS_CONFLICT',
        'ROSTER_CONFLICT',
        conflictId,
        `Dismissed warning conflict #${conflictId}: ${notes}`,
        'OPEN',
        'DISMISSED',
        notes
      );

      return res.json({ success: true, message: 'Warning conflict dismissed.' });
    } catch (error) {
      console.error('[rosterController.dismissConflict Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to dismiss conflict.' });
    }
  },

  /**
   * Export Roster Assignments as CSV Matrix with Dates on Columns (Phase 6)
   */
  exportAssignments: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { versionId, podId, brandId, processId, userId, employeeId } = req.query;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = versionId ? parseInt(versionId, 10) : null;
      if (!targetVersionId) {
        const curVer = query.get('SELECT id FROM roster_versions WHERE roster_id = ? ORDER BY version_number DESC LIMIT 1', [id]);
        targetVersionId = curVer?.id;
      }

      if (!targetVersionId) {
        return res.status(404).json({ success: false, message: 'No roster version found to export.' });
      }

      let sql = `
        SELECT 
          ra.id,
          ra.roster_version_id,
          ra.user_id,
          u.name as employee_name,
          u.name as user_name,
          u.employee_id,
          COALESCE(ra.pod_id, pm.pod_id) as pod_id,
          COALESCE(p.name, pm_p.name, 'Unassigned') as pod_name,
          ra.brand_id,
          b.name as brand_name,
          b.code as brand_code,
          ra.process_id,
          pr.name as process_name,
          pr.code as process_code,
          ra.date,
          ra.shift_type,
          ra.start_time,
          ra.end_time,
          ra.source,
          ra.status
        FROM roster_assignments ra
        JOIN users u ON u.id = ra.user_id
        LEFT JOIN pods p ON p.id = ra.pod_id
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods pm_p ON pm.pod_id = pm_p.id
        JOIN brands b ON b.id = ra.brand_id
        JOIN processes pr ON pr.id = ra.process_id
        WHERE ra.roster_version_id = ? AND ra.status != 'CANCELLED'
      `;
      const params = [targetVersionId];

      // RBAC Scoping
      if (req.user.role === 'POD_LEAD') {
        sql += ` AND (pm.pod_id = ? OR ra.pod_id = ?)`;
        params.push(req.user.podId, req.user.podId);
      } else if (req.user.role === 'EMPLOYEE') {
        sql += ` AND ra.user_id = ?`;
        params.push(req.user.id);
      } else if (podId && podId !== 'ALL') {
        const pIdInt = parseInt(podId, 10);
        sql += ` AND (pm.pod_id = ? OR ra.pod_id = ?)`;
        params.push(pIdInt, pIdInt);
      }

      if (brandId && brandId !== 'ALL') {
        sql += ` AND ra.brand_id = ?`;
        params.push(parseInt(brandId, 10));
      }
      if (processId && processId !== 'ALL') {
        sql += ` AND ra.process_id = ?`;
        params.push(parseInt(processId, 10));
      }

      const targetUserId = userId || employeeId;
      if (targetUserId && targetUserId !== 'ALL') {
        sql += ` AND ra.user_id = ?`;
        params.push(parseInt(targetUserId, 10));
      }

      sql += ` ORDER BY u.name ASC, ra.date ASC`;
      const rows = query.all(sql, params);

      const escapeCsv = (str) => {
        if (str === null || str === undefined) return '""';
        const s = String(str).replace(/"/g, '""');
        return `"${s}"`;
      };

      // Generate Dates List for the Month (Dates as Columns)
      const [yearStr, monthStr] = roster.month.split('-');
      const year = parseInt(yearStr, 10);
      const monthIndex = parseInt(monthStr, 10) - 1;
      const daysCount = new Date(year, monthIndex + 1, 0).getDate();

      const dayKeys = [];
      const dayHeaders = [];
      const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      for (let d = 1; d <= daysCount; d++) {
        const dStr = String(d).padStart(2, '0');
        const dateKey = `${roster.month}-${dStr}`;
        const dayOfWeek = weekdays[new Date(year, monthIndex, d).getDay()];
        dayKeys.push(dateKey);
        dayHeaders.push(`${dateKey} (${dayOfWeek})`);
      }

      // Group assignments by Employee (user_id)
      const employeeMap = new Map();
      rows.forEach(r => {
        if (!employeeMap.has(r.user_id)) {
          employeeMap.set(r.user_id, {
            name: r.employee_name,
            employeeId: r.employee_id || `EMP-${r.user_id}`,
            podName: r.pod_name || 'Unassigned',
            brandName: r.brand_name || '',
            processName: r.process_name || '',
            shiftsByDate: {},
            totalShifts: 0
          });
        }
        const emp = employeeMap.get(r.user_id);
        const shiftTag = `${r.brand_code || r.brand_name}: ${r.process_code || r.process_name} (${r.start_time}-${r.end_time})${r.source?.includes('MANUAL') ? ' [M]' : ''}`;
        if (!emp.shiftsByDate[r.date]) {
          emp.shiftsByDate[r.date] = [];
        }
        emp.shiftsByDate[r.date].push(shiftTag);
        emp.totalShifts += 1;
      });

      // Build Matrix CSV Header & Rows
      const headers = [
        'Employee Name',
        'Employee ID',
        'Pod',
        'Primary Brand',
        'Primary Process',
        ...dayHeaders,
        'Total Shifts'
      ];

      const csvDataRows = Array.from(employeeMap.values()).map(emp => {
        const dateCells = dayKeys.map(dateKey => {
          const shifts = emp.shiftsByDate[dateKey];
          return escapeCsv(shifts && shifts.length > 0 ? shifts.join(' | ') : 'OFF');
        });

        return [
          escapeCsv(emp.name),
          escapeCsv(emp.employeeId),
          escapeCsv(emp.podName),
          escapeCsv(emp.brandName),
          escapeCsv(emp.processName),
          ...dateCells,
          escapeCsv(emp.totalShifts)
        ].join(',');
      });

      // Summary Row: Daily Active Staffing Count across all dates
      const dailyActiveCounts = dayKeys.map(dateKey => {
        let count = 0;
        employeeMap.forEach(emp => {
          if (emp.shiftsByDate[dateKey] && emp.shiftsByDate[dateKey].length > 0) {
            count += emp.shiftsByDate[dateKey].length;
          }
        });
        return escapeCsv(count);
      });

      const summaryRow = [
        escapeCsv('TOTAL ACTIVE SHIFTS'),
        escapeCsv(''),
        escapeCsv(''),
        escapeCsv(''),
        escapeCsv(''),
        ...dailyActiveCounts,
        escapeCsv(rows.length)
      ].join(',');

      // Prepend UTF-8 BOM (\uFEFF) so Microsoft Excel opens it directly with correct columns
      const csvContent = '\uFEFF' + [
        headers.join(','),
        ...csvDataRows,
        summaryRow
      ].join('\r\n');

      logAuditEvent(
        req.user.id,
        'EXPORT_ROSTER_CSV',
        'ROSTER',
        id,
        `Exported monthly matrix CSV for roster #${id} (${employeeMap.size} staff, ${rows.length} shifts)`
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="roster_${roster.month}_schedule_matrix.csv"`);
      return res.status(200).send(csvContent);
    } catch (error) {
      console.error('[rosterController.exportAssignments Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to export assignments CSV.' });
    }
  },

  /**
   * Export Coverage & Shortage Report as CSV (Phase 6)
   */
  exportCoverageReport: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { versionId } = req.query;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = versionId ? parseInt(versionId, 10) : null;
      if (!targetVersionId) {
        const curVer = query.get('SELECT id FROM roster_versions WHERE roster_id = ? ORDER BY version_number DESC LIMIT 1', [id]);
        targetVersionId = curVer?.id;
      }

      if (!targetVersionId) {
        return res.status(404).json({ success: false, message: 'No roster version found to export coverage.' });
      }

      const gaps = query.all(`
        SELECT 
          g.date,
          b.name as brand_name,
          pr.name as process_name,
          g.required_staffing,
          g.assigned_staffing,
          g.shortage,
          g.reason,
          g.recommendation
        FROM roster_coverage_gaps g
        JOIN brands b ON b.id = g.brand_id
        JOIN processes pr ON pr.id = g.process_id
        WHERE g.roster_version_id = ?
        ORDER BY g.date ASC, b.name ASC
      `, [targetVersionId]);

      const headers = ['Date', 'Brand', 'Process', 'Required Staffing', 'Assigned Staffing', 'Shortage', 'Operational Reason', 'Actionable Recommendation'];
      const escapeCsv = (str) => {
        if (str === null || str === undefined) return '""';
        const s = String(str).replace(/"/g, '""');
        return `"${s}"`;
      };

      const csvRows = [
        headers.join(','),
        ...gaps.map(g => [
          escapeCsv(g.date),
          escapeCsv(g.brand_name),
          escapeCsv(g.process_name),
          g.required_staffing,
          g.assigned_staffing,
          g.shortage,
          escapeCsv(g.reason),
          escapeCsv(g.recommendation)
        ].join(','))
      ];

      const csvContent = csvRows.join('\r\n');

      logAuditEvent(
        req.user.id,
        'EXPORT_COVERAGE_CSV',
        'ROSTER',
        id,
        `Exported coverage report CSV for roster #${id} (${gaps.length} gaps)`
      );

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="roster_${roster.month}_coverage_report.csv"`);
      return res.status(200).send(csvContent);
    } catch (error) {
      console.error('[rosterController.exportCoverageReport Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to export coverage report CSV.' });
    }
  },

  /**
   * Validate a roster version
   */
  validateRoster: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const versionId = req.body.versionId ? parseInt(req.body.versionId, 10) : null;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = versionId;
      if (!targetVersionId) {
        const curVer = query.get('SELECT id FROM roster_versions WHERE roster_id = ? AND version_number = ?', [id, roster.current_version]);
        targetVersionId = curVer?.id;
      }

      const result = rosterValidationService.validateVersion({
        rosterId: id,
        versionId: targetVersionId
      });

      return res.json(result);
    } catch (error) {
      console.error('[rosterController.validateRoster Error]', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Publish a roster version
   */
  publishRoster: (req, res) => {
    try {
      if (req.user?.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Super Admin authorization required to publish rosters.' });
      }

      const id = parseInt(req.params.id, 10);
      const { versionId, notes = '' } = req.body;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = versionId ? parseInt(versionId, 10) : null;
      if (!targetVersionId) {
        if (assignmentId) {
          const asgn = query.get('SELECT roster_version_id FROM roster_assignments WHERE id = ?', [assignmentId]);
          if (asgn?.roster_version_id) targetVersionId = asgn.roster_version_id;
        }
      }
      if (!targetVersionId) {
        const curVer = query.get('SELECT id FROM roster_versions WHERE roster_id = ? ORDER BY version_number DESC LIMIT 1', [id]);
        targetVersionId = curVer?.id;
      }

      const result = rosterValidationService.publishVersion({
        rosterId: id,
        versionId: targetVersionId,
        publishedBy: req.user.id,
        notes
      });

      return res.json(result);
    } catch (error) {
      console.error('[rosterController.publishRoster Error]', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Modify assignment (Add, Swap, or Remove)
   */
  modifyAssignment: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const assignmentId = req.params.assignmentId ? parseInt(req.params.assignmentId, 10) : null;
      const {
        versionId,
        action = 'REPLACE', // 'ADD', 'REPLACE', 'REMOVE'
        userId,
        brandId,
        processId,
        date,
        reason = 'Supervisor shift adjustment'
      } = req.body;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      let targetVersionId = versionId ? parseInt(versionId, 10) : null;
      if (!targetVersionId) {
        if (assignmentId) {
          const asgn = query.get('SELECT roster_version_id FROM roster_assignments WHERE id = ?', [assignmentId]);
          if (asgn?.roster_version_id) targetVersionId = asgn.roster_version_id;
        }
      }
      if (!targetVersionId) {
        const curVer = query.get('SELECT id FROM roster_versions WHERE roster_id = ? ORDER BY version_number DESC LIMIT 1', [id]);
        targetVersionId = curVer?.id;
      }

      const rawUserId = req.body.userId || req.body.replacementUserId;
      const targetUserId = rawUserId ? parseInt(rawUserId, 10) : null;

      const result = rosterValidationService.modifyAssignment({
        rosterId: id,
        versionId: targetVersionId,
        assignmentId,
        action,
        userId: targetUserId,
        brandId: brandId ? parseInt(brandId, 10) : null,
        processId: processId ? parseInt(processId, 10) : null,
        date,
        modifiedBy: req.user.id,
        reason
      });

      return res.json(result);
    } catch (error) {
      console.error('[rosterController.modifyAssignment Error]', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Regenerate Roster (Creates a new version)
   */
  regenerateRoster: async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { changeNotes = 'Regenerated by Admin' } = req.body;

      const roster = query.get('SELECT * FROM rosters WHERE id = ?', [id]);
      if (!roster) return res.status(404).json({ success: false, message: 'Roster not found.' });

      const result = await rosterGenerationService.generateMonthlyRoster({
        month: roster.month,
        year: roster.year,
        scope: roster.scope,
        scopeId: roster.scope_id,
        generatedBy: req.user.id,
        targetRosterId: id,
        changeNotes
      });

      return res.status(201).json({
        success: true,
        message: `Roster #${id} regenerated into version ${result.versionNumber}.`,
        ...result
      });
    } catch (error) {
      console.error('[rosterController.regenerateRoster Error]', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Get version history
   */
  getVersions: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const versions = query.all(`
        SELECT 
          rv.*,
          u.name as created_by_name
        FROM roster_versions rv
        JOIN users u ON u.id = rv.created_by
        WHERE rv.roster_id = ?
        ORDER BY rv.version_number DESC
      `, [id]).map(v => {
        let summary = null;
        try {
          if (v.summary_json) summary = JSON.parse(v.summary_json);
        } catch (e) {}
        return { ...v, summary };
      });

      return res.json({ success: true, count: versions.length, versions });
    } catch (error) {
      console.error('[rosterController.getVersions Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to fetch version history.' });
    }
  },

  /**
   * Compare two versions
   */
  compareVersions: (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { v1, v2 } = req.query;

      if (!v1 || !v2) {
        return res.status(400).json({ success: false, message: 'v1 and v2 version numbers or IDs are required.' });
      }

      const ver1 = query.get('SELECT * FROM roster_versions WHERE roster_id = ? AND (version_number = ? OR id = ?)', [id, v1, v1]);
      const ver2 = query.get('SELECT * FROM roster_versions WHERE roster_id = ? AND (version_number = ? OR id = ?)', [id, v2, v2]);

      if (!ver1 || !ver2) {
        return res.status(404).json({ success: false, message: 'One or both versions not found.' });
      }

      const assign1 = query.all('SELECT * FROM roster_assignments WHERE roster_version_id = ? AND status != \'CANCELLED\'', [ver1.id]);
      const assign2 = query.all('SELECT * FROM roster_assignments WHERE roster_version_id = ? AND status != \'CANCELLED\'', [ver2.id]);

      const key1 = new Set(assign1.map(a => `${a.user_id}_${a.brand_id}_${a.process_id}_${a.date}`));
      const key2 = new Set(assign2.map(a => `${a.user_id}_${a.brand_id}_${a.process_id}_${a.date}`));

      const added = assign2.filter(a => !key1.has(`${a.user_id}_${a.brand_id}_${a.process_id}_${a.date}`));
      const removed = assign1.filter(a => !key2.has(`${a.user_id}_${a.brand_id}_${a.process_id}_${a.date}`));

      return res.json({
        success: true,
        rosterId: id,
        v1: ver1.version_number,
        v2: ver2.version_number,
        differencesCount: added.length + removed.length,
        addedInV2: added,
        removedInV2: removed
      });
    } catch (error) {
      console.error('[rosterController.compareVersions Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to compare versions.' });
    }
  }
};


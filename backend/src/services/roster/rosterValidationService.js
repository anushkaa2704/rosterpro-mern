import { query } from '../../database/db.js';
import { rosterInputService } from './rosterInputService.js';
import { operatingDateService } from './operatingDateService.js';
import { employeeEligibilityService } from './employeeEligibilityService.js';
import { coverageAnalysisService } from './coverageAnalysisService.js';
import { rosterConflictService } from './rosterConflictService.js';
import { logAuditEvent } from '../../middleware/rbac.js';
import { notificationService } from '../notificationService.js';

export const rosterValidationService = {
  /**
   * Re-validate a roster version in-place and update its stored conflicts & coverage gaps
   */
  validateVersion: ({ rosterId, versionId }) => {
    const roster = query.get('SELECT * FROM rosters WHERE id = ?', [rosterId]);
    if (!roster) throw new Error('Roster not found.');

    const version = query.get('SELECT * FROM roster_versions WHERE id = ? AND roster_id = ?', [versionId, rosterId]);
    if (!version) throw new Error('Roster version not found.');

    // 1. Fetch current assignments for this version
    const assignments = query.all(`
      SELECT 
        ra.id,
        ra.user_id,
        ra.brand_id,
        ra.process_id,
        ra.pod_id,
        ra.date,
        ra.shift_type,
        ra.start_time,
        ra.end_time,
        ra.source,
        ra.status,
        u.name as employee_name,
        u.employee_id,
        b.name as brand_name,
        p.name as process_name
      FROM roster_assignments ra
      JOIN users u ON u.id = ra.user_id
      JOIN brands b ON b.id = ra.brand_id
      JOIN processes p ON p.id = ra.process_id
      WHERE ra.roster_version_id = ? AND ra.status != 'CANCELLED'
    `, [versionId]);

    // 2. Fetch input data for this period
    const inputData = rosterInputService.fetchInputData({
      month: roster.month,
      year: roster.year,
      scope: roster.scope,
      scopeId: roster.scope_id
    });

    // 3. Operating requirements
    const requirements = operatingDateService.calculateOperatingRequirements({
      brandProcesses: inputData.brandProcesses,
      period: inputData.period,
      operatingSchedules: inputData.operatingSchedules,
      calendarHolidays: inputData.calendarHolidays,
      calendarOverrides: inputData.calendarOverrides
    });

    // 4. Run conflict audit
    const conflictReport = rosterConflictService.detectConflicts({
      assignments: assignments.map(a => ({
        id: a.id,
        user_id: a.user_id,
        brand_id: a.brand_id,
        process_id: a.process_id,
        date: a.date
      })),
      requirements,
      employees: inputData.employees,
      employeeAssignments: inputData.employeeAssignments,
      weeklyOffs: inputData.weeklyOffs,
      approvedLeaves: inputData.approvedLeaves,
      pendingLeaves: inputData.pendingLeaves,
      approvedCompOffs: inputData.approvedCompOffs,
      availabilityRestrictions: inputData.availabilityRestrictions
    });

    // 5. Analyze coverage gaps
    const coverageReport = coverageAnalysisService.analyzeCoverage({
      requirements,
      assignments: assignments.map(a => ({
        user_id: a.user_id,
        brand_id: a.brand_id,
        process_id: a.process_id,
        date: a.date
      })),
      brandProcesses: inputData.brandProcesses,
      employees: inputData.employees
    });

    // 6. Persist updated conflicts and gaps in database
    query.transaction(() => {
      // Clear existing gaps & conflicts for this version
      query.run('DELETE FROM roster_coverage_gaps WHERE roster_version_id = ?', [versionId]);
      query.run('DELETE FROM roster_conflicts WHERE roster_version_id = ?', [versionId]);

      // Re-insert gaps
      for (const g of coverageReport.gaps) {
        query.run(`
          INSERT INTO roster_coverage_gaps (
            roster_id, roster_version_id, date, brand_id, process_id,
            required_staffing, assigned_staffing, shortage, reason, recommendation
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          rosterId,
          versionId,
          g.date,
          g.brandId,
          g.processId,
          g.requiredStaffing,
          g.assignedStaffing,
          g.shortage,
          g.reason,
          g.recommendation
        ]);
      }

      // Re-insert conflicts
      for (const c of conflictReport.conflicts) {
        query.run(`
          INSERT INTO roster_conflicts (
            roster_id, roster_version_id, date, user_id, conflict_type, severity, description
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
          rosterId,
          versionId,
          c.date,
          c.userId || null,
          c.conflictType,
          c.severity,
          c.description
        ]);
      }

      // Update version status and summary
      const status = conflictReport.isValidForPublish ? 'VALIDATED' : 'DRAFT';
      const summaryPayload = {
        ...coverageReport.summary,
        hardViolationCount: conflictReport.hardViolationCount,
        warningCount: conflictReport.warningCount,
        lastValidatedAt: new Date().toISOString()
      };

      query.run(`
        UPDATE roster_versions 
        SET status = ?, summary_json = ? 
        WHERE id = ?
      `, [status, JSON.stringify(summaryPayload), versionId]);

      query.run(`
        UPDATE rosters 
        SET status = ?, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ? AND status != 'PUBLISHED'
      `, [status, rosterId]);
    });

    return {
      success: true,
      isValidForPublish: conflictReport.isValidForPublish,
      conflictReport,
      coverageReport,
      assignmentsCount: assignments.length
    };
  },

  /**
   * Publish a validated roster version
   * Hard Constraint Check: Roster CANNOT be published if hard constraint violations exist!
   */
  publishVersion: ({ rosterId, versionId, publishedBy, notes = '' }) => {
    const roster = query.get('SELECT * FROM rosters WHERE id = ?', [rosterId]);
    if (!roster) throw new Error('Roster not found.');

    const version = query.get('SELECT * FROM roster_versions WHERE id = ? AND roster_id = ?', [versionId, rosterId]);
    if (!version) throw new Error('Roster version not found.');

    // 1. Run live validation to ensure zero hard constraint violations
    const validation = rosterValidationService.validateVersion({ rosterId, versionId });
    if (!validation.isValidForPublish) {
      const violations = validation.conflictReport.hardViolations.map(v => v.description).join('; ');
      throw new Error(`Cannot publish roster: ${validation.conflictReport.hardViolationCount} critical violation(s) detected: ${violations}`);
    }

    // 2. Fetch assignments to sync into published roster_schedules
    const assignments = query.all(`
      SELECT * FROM roster_assignments 
      WHERE roster_version_id = ? AND status != 'CANCELLED'
    `, [versionId]);

    query.transaction(() => {
      // Mark any other published version of this roster as SUPERSEDED
      query.run(`
        UPDATE roster_versions 
        SET status = 'SUPERSEDED' 
        WHERE roster_id = ? AND status = 'PUBLISHED'
      `, [rosterId]);

      // Set this version to PUBLISHED
      query.run(`
        UPDATE roster_versions 
        SET status = 'PUBLISHED' 
        WHERE id = ?
      `, [versionId]);

      // Update Roster status
      query.run(`
        UPDATE rosters 
        SET status = 'PUBLISHED', published_by = ?, published_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `, [publishedBy, rosterId]);

      // Optional Publication History
      try {
        query.run(`
          INSERT INTO roster_publication_history (
            roster_id, version_number, published_by, notes
          ) VALUES (?, ?, ?, ?)
        `, [rosterId, version.version_number, publishedBy, notes || 'Published by Administrator']);
      } catch (e) {
        // Ignored if optional publication history table is removed
      }

      // Synchronize into roster_schedules for legacy views and employee dashboards
      // First remove existing published schedules for this month and scope
      query.run('DELETE FROM roster_schedules WHERE month = ?', [roster.month]);

      for (const a of assignments) {
        query.run(`
          INSERT INTO roster_schedules (
            month, user_id, pod_id, brand_id, process_id, date, shift_type, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PUBLISHED')
        `, [
          roster.month,
          a.user_id,
          a.pod_id || 1,
          a.brand_id,
          a.process_id,
          a.date,
          a.shift_type || 'GENERAL'
        ]);
      }
    });

    logAuditEvent(
      publishedBy,
      'PUBLISH_ROSTER',
      'ROSTER',
      rosterId,
      `Published Monthly Roster #${rosterId} (v${version.version_number}) for ${roster.month}.`,
      'VALIDATED',
      'PUBLISHED',
      notes || 'Official publication by Administrator'
    );

    notificationService.createNotification({
      role: 'ALL',
      type: 'ROSTER_PUBLISHED',
      title: `Official Roster Published: ${roster.month}`,
      message: `The official work schedule for ${roster.month} (v${version.version_number}) is now published and active.`,
      link: '/admin?tab=roster',
      metadata: { rosterId, versionNumber: version.version_number }
    });

    return {
      success: true,
      message: `Roster #${rosterId} (version ${version.version_number}) published successfully.`,
      rosterId,
      versionId,
      versionNumber: version.version_number,
      publishedAt: new Date().toISOString()
    };
  },

  /**
   * Manual modifications (Add, Swap, or Remove an assignment)
   */
  modifyAssignment: ({
    rosterId,
    versionId,
    assignmentId = null,
    action, // 'ADD', 'REPLACE', 'REMOVE'
    userId,
    brandId,
    processId,
    date,
    modifiedBy,
    reason = 'Supervisor shift adjustment'
  }) => {
    const version = query.get('SELECT * FROM roster_versions WHERE id = ? AND roster_id = ?', [versionId, rosterId]);
    if (!version) throw new Error('Roster version not found.');

    if (version.status === 'PUBLISHED') {
      throw new Error('Cannot directly modify a PUBLISHED roster. Please trigger a regeneration to create a new draft version.');
    }

    if (action === 'REMOVE') {
      if (!assignmentId) throw new Error('assignmentId is required to remove an assignment.');
      const current = query.get('SELECT * FROM roster_assignments WHERE id = ?', [assignmentId]);
      query.run('DELETE FROM roster_assignments WHERE id = ? AND roster_version_id = ?', [assignmentId, versionId]);
      if (current?.user_id && !userId) {
        userId = current.user_id;
      }
    } else if (action === 'ADD') {
      if (!userId || !brandId || !processId || !date) {
        throw new Error('userId, brandId, processId, and date are required to add an assignment.');
      }

      // Check double booking
      const existing = query.get(`
        SELECT id FROM roster_assignments 
        WHERE roster_version_id = ? AND user_id = ? AND date = ? AND status != 'CANCELLED'
      `, [versionId, userId, date]);

      if (existing) {
        throw new Error('Double booking prevented: Employee is already assigned to work on this date.');
      }

      // Check pod for user
      const userPod = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [userId]);

      query.run(`
        INSERT INTO roster_assignments (
          roster_id, roster_version_id, user_id, brand_id, process_id, pod_id,
          date, shift_type, start_time, end_time, source, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'GENERAL', '09:00', '18:00', 'MANUAL_ADD', 'ASSIGNED')
      `, [rosterId, versionId, userId, brandId, processId, userPod?.pod_id || null, date]);
    } else if (action === 'REPLACE') {
      // If assignmentId is missing but we have brand, process, user, and date (e.g., clicking on an unassigned gap/slot),
      // seamlessly treat as an assignment addition
      if (!assignmentId && userId && brandId && processId && date) {
        const existing = query.get(`
          SELECT id FROM roster_assignments 
          WHERE roster_version_id = ? AND user_id = ? AND date = ? AND status != 'CANCELLED'
        `, [versionId, userId, date]);

        if (existing) {
          throw new Error('Double booking prevented: Selected employee is already assigned to work on this date.');
        }

        const userPod = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [userId]);

        query.run(`
          INSERT INTO roster_assignments (
            roster_id, roster_version_id, user_id, brand_id, process_id, pod_id,
            date, shift_type, start_time, end_time, source, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'GENERAL', '09:00', '18:00', 'MANUAL_ADD', 'ASSIGNED')
        `, [rosterId, versionId, userId, brandId, processId, userPod?.pod_id || null, date]);
      } else {
        if (!userId) {
          throw new Error('A valid employee must be selected for assignment.');
        }

        const current = assignmentId ? query.get('SELECT * FROM roster_assignments WHERE id = ?', [assignmentId]) : null;
        if (!current) {
          if (!brandId || !processId || !date) {
            throw new Error('assignmentId and new userId are required to replace an assigned employee.');
          }
          const userPod = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [userId]);
          query.run(`
            INSERT INTO roster_assignments (
              roster_id, roster_version_id, user_id, brand_id, process_id, pod_id,
              date, shift_type, start_time, end_time, source, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'GENERAL', '09:00', '18:00', 'MANUAL_ADD', 'ASSIGNED')
          `, [rosterId, versionId, userId, brandId, processId, userPod?.pod_id || null, date]);
        } else {
          const activeVersionId = versionId || current.roster_version_id;

          // Check double booking for new user on that date
          const doubleCheck = query.get(`
            SELECT id FROM roster_assignments 
            WHERE roster_version_id = ? AND user_id = ? AND date = ? AND id != ? AND status != 'CANCELLED'
          `, [activeVersionId, userId, current.date, assignmentId]);

          if (doubleCheck) {
            throw new Error('Double booking prevented: Target replacement employee is already assigned on this date.');
          }

          const userPod = query.get('SELECT pod_id FROM pod_memberships WHERE user_id = ? LIMIT 1', [userId]);

          query.run(`
            UPDATE roster_assignments 
            SET user_id = ?, pod_id = ?, source = 'MANUAL_SWAP', status = 'ASSIGNED', updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [userId, userPod?.pod_id || null, assignmentId]);
        }
      }
    }

    // Re-run validation to immediately refresh conflicts and coverage gaps
    const revalidation = rosterValidationService.validateVersion({ rosterId, versionId });

    logAuditEvent(
      modifiedBy,
      'MODIFY_ASSIGNMENT',
      'ROSTER_ASSIGNMENT',
      assignmentId,
      `Manual assignment edit (${action}) applied to Roster #${rosterId} (v${version.version_number}).`,
      action === 'REPLACE' ? 'REASSIGNED' : action,
      userId ? `User #${userId}` : 'UNASSIGNED',
      reason || 'Supervisor shift adjustment'
    );

    if (userId) {
      notificationService.createNotification({
        userId,
        type: 'ASSIGNMENT_CHANGED',
        title: 'Shift Assignment Updated',
        message: `Your roster shift has been updated (${action}) for roster #${rosterId}.`,
        link: '/employee?tab=roster',
        metadata: { rosterId, versionId, assignmentId, action }
      });
    }

    return {
      success: true,
      action,
      revalidation
    };
  }
};


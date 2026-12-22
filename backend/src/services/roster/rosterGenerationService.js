import { query } from '../../database/db.js';
import { rosterInputService } from './rosterInputService.js';
import { operatingDateService } from './operatingDateService.js';
import { employeeEligibilityService } from './employeeEligibilityService.js';
import { workloadBalancingService } from './workloadBalancingService.js';
import { coverageAnalysisService } from './coverageAnalysisService.js';
import { rosterConflictService } from './rosterConflictService.js';
import { logAuditEvent } from '../../middleware/rbac.js';
import { notificationService } from '../notificationService.js';

export const rosterGenerationService = {
  /**
   * Core Deterministic Constraint-Aware Monthly Roster Generator
   */
  generateMonthlyRoster: async ({
    month,
    year,
    scope = 'ORGANIZATION',
    scopeId = null,
    generatedBy = null,
    requestedByUserId = null,
    targetRosterId = null,
    changeNotes = 'Initial draft generation'
  }) => {
    const startTime = Date.now();

    let effectiveUserId = generatedBy || requestedByUserId;
    const userExists = effectiveUserId ? query.get('SELECT id FROM users WHERE id = ?', [effectiveUserId]) : null;
    if (!userExists) {
      const defaultAdmin = query.get("SELECT id FROM users WHERE role_id = 1 LIMIT 1");
      effectiveUserId = defaultAdmin?.id || 337;
    }

    // 1. Fetch Input Data
    const inputData = rosterInputService.fetchInputData({ month, year, scope, scopeId });

    // 2. Pre-validate Inputs
    const preValidation = rosterInputService.preValidateInputs(inputData);
    if (!preValidation.isValid) {
      throw new Error(`Pre-generation validation failed: ${preValidation.errors.join('; ')}`);
    }

    // 3. Calculate Daily Operating Requirements for all Brand Processes
    const requirements = operatingDateService.calculateOperatingRequirements({
      brandProcesses: inputData.brandProcesses,
      period: inputData.period,
      operatingSchedules: inputData.operatingSchedules,
      calendarHolidays: inputData.calendarHolidays,
      calendarOverrides: inputData.calendarOverrides
    });

    // 4. Create Fast In-Memory Availability Index
    const availabilityIndex = employeeEligibilityService.createAvailabilityIndex({
      weeklyOffs: inputData.weeklyOffs,
      approvedLeaves: inputData.approvedLeaves,
      pendingLeaves: inputData.pendingLeaves,
      approvedCompOffs: inputData.approvedCompOffs,
      availabilityRestrictions: inputData.availabilityRestrictions
    });

    // 5. Initialize Workload and Fairness Tracking State
    const workloadState = workloadBalancingService.initWorkloadState();

    // 6. Group Requirements by Date for Coordinated Daily Allocation
    const requirementsByDate = new Map();
    requirements.forEach(req => {
      const list = requirementsByDate.get(req.date) || [];
      list.push(req);
      requirementsByDate.set(req.date, list);
    });

    // Sort dates chronologically
    const sortedDates = Array.from(requirementsByDate.keys()).sort();
    const generatedAssignments = [];

    // 7. Deterministic Allocation Loop across Operating Dates
    sortedDates.forEach(date => {
      const dayReqs = requirementsByDate.get(date) || [];
      // Tracks employees already assigned to any brand/process on this date to strictly prevent double-booking
      const assignedEmployeesOnDate = new Set();

      // Sort requirements on same date: higher required staffing first, then dedicated processes
      dayReqs.sort((a, b) => b.requiredStaffing - a.requiredStaffing);

      dayReqs.forEach(req => {
        if (!req.isOpen || req.requiredStaffing <= 0) {
          return; // Skip closed dates
        }

        // Filter eligible candidates
        const eligibleCandidates = [];
        inputData.employees.forEach(emp => {
          const check = employeeEligibilityService.checkEligibility({
            employee: emp,
            date: req.date,
            dayOfWeek: req.dayOfWeek,
            brandId: req.brandId,
            processId: req.processId,
            employeeAssignments: inputData.employeeAssignments,
            availabilityIndex,
            assignedEmployeesOnDate
          });

          if (check.isEligible) {
            eligibleCandidates.push({
              employee: emp,
              assignmentDetails: check.assignmentDetails,
              hasPendingLeave: check.hasPendingLeave
            });
          }
        });

        // Rank candidates using soft constraints & workload fairness
        const rankedCandidates = workloadBalancingService.rankCandidates({
          candidates: eligibleCandidates,
          date: req.date,
          dayOfWeek: req.dayOfWeek,
          brandId: req.brandId,
          processId: req.processId,
          workloadState
        });

        // Allocate up to requiredStaffing
        const countToAssign = Math.min(req.requiredStaffing, rankedCandidates.length);

        for (let i = 0; i < countToAssign; i++) {
          const selected = rankedCandidates[i];
          const emp = selected.employee;

          const assignment = {
            userId: emp.id,
            employeeName: emp.name,
            employeeId: emp.employee_id,
            podId: emp.pod_id,
            podName: emp.pod_name,
            brandId: req.brandId,
            brandName: req.brandName,
            processId: req.processId,
            processName: req.processName,
            date: req.date,
            shiftType: 'GENERAL',
            startTime: req.openTime || '09:00',
            endTime: req.closeTime || '18:00',
            source: 'AUTO',
            status: 'ASSIGNED'
          };

          generatedAssignments.push(assignment);
          assignedEmployeesOnDate.add(emp.id);

          // Update workload tracking
          workloadBalancingService.recordAssignment(
            workloadState,
            emp.id,
            req.date,
            req.dayOfWeek,
            req.brandId
          );
        }
      });
    });

    // 8. Analyze Coverage Gaps and Metrics
    const coverageReport = coverageAnalysisService.analyzeCoverage({
      requirements,
      assignments: generatedAssignments.map(a => ({
        user_id: a.userId,
        brand_id: a.brandId,
        process_id: a.processId,
        date: a.date
      })),
      brandProcesses: inputData.brandProcesses,
      employees: inputData.employees
    });

    // 9. Run Conflict Validation Engine
    const conflictReport = rosterConflictService.detectConflicts({
      assignments: generatedAssignments.map(a => ({
        user_id: a.userId,
        brand_id: a.brandId,
        process_id: a.processId,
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

    const executionTimeMs = Date.now() - startTime;

    // 10. Persist Roster in Relational Database using Atomic Transaction
    const persisted = query.transaction(() => {
      let rosterId = targetRosterId;
      let versionNumber = 1;

      if (!rosterId) {
        // Create new Roster
        const scopeCode = scope === 'ORGANIZATION' ? 'ALL' : `${scope}-${scopeId || 0}`;
        const rosterCode = `RST-${month}-${scopeCode}-V1`;

        // Check if roster already exists for period and scope
        const existingRoster = query.get(`
          SELECT id, current_version, status FROM rosters
          WHERE month = ? AND scope = ? AND (scope_id = ? OR (scope_id IS NULL AND ? IS NULL))
        `, [month, scope, scopeId, scopeId]);

        if (existingRoster) {
          rosterId = existingRoster.id;
          versionNumber = existingRoster.current_version + 1;
          query.run(`
            UPDATE rosters 
            SET current_version = ?, status = 'DRAFT', updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [versionNumber, rosterId]);
        } else {
          const insertRoster = query.run(`
            INSERT INTO rosters (
              code, month, year, scope, scope_id, status, current_version, generated_by
            ) VALUES (?, ?, ?, ?, ?, 'DRAFT', 1, ?)
          `, [rosterCode, month, inputData.period.year, scope, scopeId, effectiveUserId]);
          rosterId = insertRoster.lastInsertRowid;
          versionNumber = 1;
        }
      } else {
        const existing = query.get('SELECT current_version FROM rosters WHERE id = ?', [rosterId]);
        versionNumber = (existing?.current_version || 1) + 1;
        query.run(`
          UPDATE rosters 
          SET current_version = ?, status = 'DRAFT', updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [versionNumber, rosterId]);
      }

      // Create Roster Version Record
      const summaryPayload = {
        ...coverageReport.summary,
        hardViolationCount: conflictReport.hardViolationCount,
        warningCount: conflictReport.warningCount,
        executionTimeMs,
        generatedAt: new Date().toISOString()
      };

      const insertVersion = query.run(`
        INSERT INTO roster_versions (
          roster_id, version_number, status, summary_json, change_summary, created_by
        ) VALUES (?, ?, 'DRAFT', ?, ?, ?)
      `, [rosterId, versionNumber, JSON.stringify(summaryPayload), changeNotes, effectiveUserId]);
      const versionId = insertVersion.lastInsertRowid;

      // Insert Roster Assignments
      for (const a of generatedAssignments) {
        query.run(`
          INSERT INTO roster_assignments (
            roster_id, roster_version_id, user_id, brand_id, process_id, pod_id,
            date, shift_type, start_time, end_time, source, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          rosterId,
          versionId,
          a.userId,
          a.brandId,
          a.processId,
          a.podId || null,
          a.date,
          a.shiftType,
          a.startTime,
          a.endTime,
          a.source,
          a.status
        ]);
      }

      // Insert Coverage Gaps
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

      // Insert Conflicts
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

      // Optional Generation Run Log
      try {
        query.run(`
          INSERT INTO roster_generation_runs (
            roster_id, triggered_by, month, scope, scope_id, execution_time_ms,
            input_metrics_json, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'SUCCESS')
        `, [
          rosterId,
          effectiveUserId,
          month,
          scope,
          scopeId,
          executionTimeMs,
          JSON.stringify(preValidation.stats)
        ]);
      } catch (e) {
        // Ignored if optional telemetry table is removed
      }

      return {
        rosterId,
        versionId,
        versionNumber
      };
    });

    logAuditEvent(
      effectiveUserId,
      'GENERATE_ROSTER',
      'ROSTER',
      persisted.rosterId,
      `Generated Monthly Roster draft #${persisted.rosterId} (v${persisted.versionNumber}) for ${month} [${scope}]. ${generatedAssignments.length} assignments created.`,
      null,
      `v${persisted.versionNumber}`,
      changeNotes || 'Automated monthly generation run'
    );

    notificationService.createNotification({
      role: 'ADMIN',
      type: 'ROSTER_VERSION_GENERATED',
      title: `New Roster Version Generated`,
      message: `Roster #${persisted.rosterId} (v${persisted.versionNumber}) for ${month} created with ${generatedAssignments.length} shifts.`,
      link: '/admin?tab=roster',
      metadata: { rosterId: persisted.rosterId, versionNumber: persisted.versionNumber }
    });

    return {
      success: true,
      rosterId: persisted.rosterId,
      versionId: persisted.versionId,
      versionNumber: persisted.versionNumber,
      month,
      scope,
      scopeId,
      status: 'DRAFT',
      executionTimeMs,
      summary: {
        ...coverageReport.summary,
        hardViolationCount: conflictReport.hardViolationCount,
        warningCount: conflictReport.warningCount,
        isValidForPublish: conflictReport.isValidForPublish
      },
      coverageReport,
      conflictReport,
      assignments: generatedAssignments,
      workloadDistribution: coverageReport.workloadDistribution
    };
  }
};


import { query } from '../../database/db.js';

export const rosterInputService = {
  /**
   * Fetch all relational data required for monthly roster generation in-memory
   */
  fetchInputData: ({ month, year, scope = 'ORGANIZATION', scopeId = null }) => {
    const [mYearStr, mMonthStr] = month.split('-');
    const mYear = parseInt(mYearStr, 10) || year;
    const mMonth = parseInt(mMonthStr, 10);
    const daysInMonth = new Date(mYear, mMonth, 0).getDate();
    const startDate = `${month}-01`;
    const endDate = `${month}-${String(daysInMonth).padStart(2, '0')}`;

    // 1. Fetch Active Employees
    let employeesQuery = `
      SELECT DISTINCT 
        u.id, 
        u.employee_id, 
        u.name, 
        u.email, 
        r.name as role, 
        u.status, 
        u.joining_date, 
        u.employment_type,
        pm.pod_id,
        p.name as pod_name,
        pm.is_lead
      FROM users u
      JOIN roles r ON r.id = u.role_id
      LEFT JOIN pod_memberships pm ON pm.user_id = u.id
      LEFT JOIN pods p ON p.id = pm.pod_id
      WHERE u.is_active = 1 AND u.status = 'ACTIVE'
    `;
    let empParams = [];
    if (scope === 'POD' && scopeId) {
      employeesQuery += ' AND pm.pod_id = ?';
      empParams.push(parseInt(scopeId, 10));
    }
    employeesQuery += ' ORDER BY u.name ASC';
    const employees = query.all(employeesQuery, empParams);
    const employeeIds = employees.map(e => e.id);

    // 2. Fetch Brand Processes based on Scope
    let bpQuery = `
      SELECT 
        bp.id,
        bp.brand_id,
        bp.process_id,
        b.name as brand_name,
        b.code as brand_code,
        p.name as process_name,
        p.code as process_code,
        COALESCE(bp.min_staffing, 1) as min_staffing,
        COALESCE(bp.target_staffing, 2) as target_staffing,
        COALESCE(bp.max_staffing, 5) as max_staffing,
        bp.continuous_coverage,
        bp.operating_hours,
        bp.calendar_type
      FROM brand_processes bp
      JOIN brands b ON b.id = bp.brand_id
      JOIN processes p ON p.id = bp.process_id
      WHERE bp.status = 'ACTIVE' AND b.status = 'ACTIVE' AND p.status = 'ACTIVE'
    `;
    let bpParams = [];

    if (scope === 'BRAND' && scopeId) {
      bpQuery += ' AND bp.brand_id = ?';
      bpParams.push(parseInt(scopeId, 10));
    } else if (scope === 'PROCESS' && scopeId) {
      bpQuery += ' AND bp.process_id = ?';
      bpParams.push(parseInt(scopeId, 10));
    } else if (scope === 'POD' && scopeId) {
      // Find brands assigned to members of this pod
      bpQuery += `
        AND bp.brand_id IN (
          SELECT DISTINCT ea.brand_id 
          FROM employee_assignments ea
          JOIN pod_memberships pm ON pm.user_id = ea.user_id
          WHERE pm.pod_id = ? AND ea.status = 'ACTIVE'
        )
      `;
      bpParams.push(parseInt(scopeId, 10));
    }

    bpQuery += ' ORDER BY b.name ASC, p.name ASC';
    const brandProcesses = query.all(bpQuery, bpParams);
    const bpIds = brandProcesses.map(bp => bp.id);

    // 3. Fetch Active Employee Brand/Process Assignments
    let assignmentsQuery = `
      SELECT 
        ea.id,
        ea.user_id,
        ea.brand_id,
        ea.process_id,
        ea.assignment_type,
        ea.is_primary,
        ea.start_date,
        ea.end_date,
        ea.status
      FROM employee_assignments ea
      WHERE ea.status = 'ACTIVE'
        AND (ea.start_date IS NULL OR ea.start_date <= ?)
        AND (ea.end_date IS NULL OR ea.end_date >= ?)
    `;
    const employeeAssignments = query.all(assignmentsQuery, [endDate, startDate]);

    // 4. Fetch Operating Schedules for Brand Processes
    let schedules = [];
    if (bpIds.length > 0) {
      const placeholders = bpIds.map(() => '?').join(',');
      schedules = query.all(`
        SELECT 
          id,
          brand_process_id,
          day_of_week,
          day_name,
          is_open,
          open_time,
          close_time,
          required_staffing
        FROM operating_schedules
        WHERE brand_process_id IN (${placeholders})
      `, bpIds);
    }

    // 5. Fetch Public Holidays
    let holidays = [];
    if (bpIds.length > 0) {
      const placeholders = bpIds.map(() => '?').join(',');
      holidays = query.all(`
        SELECT 
          id,
          brand_process_id,
          holiday_date,
          name,
          is_closed,
          open_time,
          close_time,
          required_staffing
        FROM calendar_holidays
        WHERE (brand_process_id IN (${placeholders}) OR brand_process_id IS NULL)
          AND holiday_date >= ? AND holiday_date <= ?
      `, [...bpIds, startDate, endDate]);
    }

    // 6. Calendar Date Overrides (Simplified - Handled via Operating Schedules & Holidays)
    const overrides = [];

    // 7. Fetch Employee Weekly Offs
    let weeklyOffs = [];
    if (employeeIds.length > 0) {
      const placeholders = employeeIds.map(() => '?').join(',');
      weeklyOffs = query.all(`
        SELECT 
          id,
          user_id,
          off_type,
          day_of_week,
          day_name,
          pattern,
          effective_from,
          effective_to,
          is_active
        FROM employee_weekly_offs
        WHERE user_id IN (${placeholders})
          AND is_active = 1
          AND (effective_from IS NULL OR effective_from <= ?)
          AND (effective_to IS NULL OR effective_to >= ?)
      `, [...employeeIds, endDate, startDate]);
    }

    // 8. Fetch Approved Leaves
    let approvedLeaves = [];
    let pendingLeaves = [];
    if (employeeIds.length > 0) {
      const placeholders = employeeIds.map(() => '?').join(',');
      const allLeaves = query.all(`
        SELECT 
          id,
          user_id,
          leave_type,
          start_date,
          end_date,
          duration_days,
          is_half_day,
          half_day_period,
          status,
          reason
        FROM leave_requests
        WHERE user_id IN (${placeholders})
          AND status IN ('APPROVED', 'PENDING')
          AND start_date <= ? AND end_date >= ?
      `, [...employeeIds, endDate, startDate]);

      approvedLeaves = allLeaves.filter(l => l.status === 'APPROVED');
      pendingLeaves = allLeaves.filter(l => l.status === 'PENDING');
    }

    // 9. Approved Comp-Off Usages (Simplified / Optional)
    const approvedCompOffs = [];

    // 10. Availability Restrictions (Simplified / Handled via Weekly Offs & Leaves)
    const restrictions = [];

    return {
      period: {
        month,
        year: mYear,
        monthNumber: mMonth,
        startDate,
        endDate,
        daysInMonth
      },
      scope: {
        type: scope,
        id: scopeId
      },
      employees,
      brandProcesses,
      employeeAssignments,
      operatingSchedules: schedules,
      calendarHolidays: holidays,
      calendarOverrides: overrides,
      weeklyOffs,
      approvedLeaves,
      pendingLeaves,
      approvedCompOffs,
      availabilityRestrictions: restrictions
    };
  },

  /**
   * Pre-generation validation of input data
   */
  preValidateInputs: (inputData) => {
    const errors = [];
    const warnings = [];

    const {
      employees,
      brandProcesses,
      employeeAssignments,
      operatingSchedules,
      period
    } = inputData;

    // Check employees
    if (!employees || employees.length === 0) {
      errors.push('No active employees found in the selected scope.');
    }

    // Check brand processes
    if (!brandProcesses || brandProcesses.length === 0) {
      errors.push('No active brand processes found matching the selected scope.');
    } else {
      brandProcesses.forEach(bp => {
        // Check if assignments exist for this bp
        const assigned = employeeAssignments.filter(
          ea => ea.brand_id === bp.brand_id && ea.process_id === bp.process_id
        );
        if (assigned.length === 0) {
          warnings.push(`Brand Process "${bp.brand_name} - ${bp.process_name}" has 0 assigned employees. Will be flagged as an unstaffed coverage gap.`);
        } else if (assigned.length < bp.min_staffing) {
          warnings.push(
            `Brand Process "${bp.brand_name} - ${bp.process_name}" has only ${assigned.length} assigned employee(s), while minimum required staffing is ${bp.min_staffing}. Potential coverage deficit expected.`
          );
        }

        // Check if operating schedules exist
        const sched = operatingSchedules.filter(s => s.brand_process_id === bp.id);
        if (sched.length === 0) {
          warnings.push(`Brand Process "${bp.brand_name} - ${bp.process_name}" has no customized operating schedule. Will fallback to default Monday-Saturday schedule.`);
        }
      });
    }

    // Employee weekly offs check
    const employeesWithoutWeeklyOff = employees.filter(e => {
      const offs = inputData.weeklyOffs.filter(w => w.user_id === e.id);
      return offs.length === 0;
    });
    if (employeesWithoutWeeklyOff.length > 0) {
      warnings.push(`${employeesWithoutWeeklyOff.length} employee(s) have no explicit weekly off configured. Default Sunday off will be applied.`);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      stats: {
        totalEmployees: employees.length,
        totalBrandProcesses: brandProcesses.length,
        totalAssignments: employeeAssignments.length,
        totalApprovedLeaves: inputData.approvedLeaves.length,
        totalPendingLeaves: inputData.pendingLeaves.length,
        totalCompOffs: inputData.approvedCompOffs.length,
        daysInMonth: period.daysInMonth
      }
    };
  }
};


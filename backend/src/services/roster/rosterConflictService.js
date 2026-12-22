const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

export const rosterConflictService = {
  /**
   * Comprehensive conflict audit for a roster version
   */
  detectConflicts: ({
    assignments = [],
    requirements = [],
    employees = [],
    employeeAssignments = [],
    weeklyOffs = [],
    approvedLeaves = [],
    pendingLeaves = [],
    approvedCompOffs = [],
    availabilityRestrictions = []
  }) => {
    const conflicts = [];

    // Lookup Maps
    const employeeMap = new Map();
    employees.forEach(e => employeeMap.set(e.id, e));

    const requirementMap = new Map();
    requirements.forEach(r => {
      requirementMap.set(`${r.brandId}_${r.processId}_${r.date}`, r);
    });

    const activeAssignmentsSet = new Set();
    employeeAssignments.forEach(ea => {
      activeAssignmentsSet.add(`${ea.user_id}_${ea.brand_id}_${ea.process_id}`);
    });

    const leaveMap = new Map();
    approvedLeaves.forEach(l => {
      const start = new Date(l.start_date);
      const end = new Date(l.end_date);
      let cur = new Date(start);
      while (cur <= end) {
        leaveMap.set(`${l.user_id}_${cur.toISOString().slice(0, 10)}`, l);
        cur.setDate(cur.getDate() + 1);
      }
    });

    const pendingLeaveMap = new Map();
    pendingLeaves.forEach(l => {
      const start = new Date(l.start_date);
      const end = new Date(l.end_date);
      let cur = new Date(start);
      while (cur <= end) {
        pendingLeaveMap.set(`${l.user_id}_${cur.toISOString().slice(0, 10)}`, l);
        cur.setDate(cur.getDate() + 1);
      }
    });

    const compoffMap = new Map();
    approvedCompOffs.forEach(co => {
      compoffMap.set(`${co.user_id}_${co.requested_date}`, co);
    });

    const weeklyOffByUser = new Map();
    weeklyOffs.forEach(wo => {
      const list = weeklyOffByUser.get(wo.user_id) || [];
      list.push(wo);
      weeklyOffByUser.set(wo.user_id, list);
    });

    // 1. Double Booking & Assignment Specific Checks
    const userDateAssignments = new Map(); // `userId_date` -> count

    assignments.forEach(a => {
      const user = employeeMap.get(a.user_id);
      const userDateKey = `${a.user_id}_${a.date}`;
      const count = userDateAssignments.get(userDateKey) || 0;
      userDateAssignments.set(userDateKey, count + 1);

      // Double booking check
      if (count >= 1) {
        conflicts.push({
          date: a.date,
          userId: a.user_id,
          employeeName: user?.name || `Employee #${a.user_id}`,
          conflictType: 'DOUBLE_BOOKING',
          severity: 'CRITICAL',
          description: `Employee ${user?.name || a.user_id} is assigned multiple times on ${a.date}.`
        });
      }

      // Inactive user check
      if (!user || user.status !== 'ACTIVE') {
        conflicts.push({
          date: a.date,
          userId: a.user_id,
          employeeName: user?.name || `Employee #${a.user_id}`,
          conflictType: 'INACTIVE_USER',
          severity: 'CRITICAL',
          description: `Assigned employee ${user?.name || a.user_id} is inactive.`
        });
      }

      // Closed day assignment check
      const req = requirementMap.get(`${a.brand_id}_${a.process_id}_${a.date}`);
      if (req && !req.isOpen) {
        conflicts.push({
          date: a.date,
          userId: a.user_id,
          employeeName: user?.name || `Employee #${a.user_id}`,
          conflictType: 'CLOSED_DAY_ASSIGNMENT',
          severity: 'CRITICAL',
          description: `Assigned to ${req.brandName} - ${req.processName} on a closed date (${req.reason || 'Closed'}).`
        });
      }

      // Invalid brand-process assignment check
      const hasAssignment = activeAssignmentsSet.has(`${a.user_id}_${a.brand_id}_${a.process_id}`);
      if (!hasAssignment) {
        conflicts.push({
          date: a.date,
          userId: a.user_id,
          employeeName: user?.name || `Employee #${a.user_id}`,
          conflictType: 'INVALID_ASSIGNMENT',
          severity: 'CRITICAL',
          description: `Employee ${user?.name || a.user_id} does not have an active assignment to brand #${a.brand_id} / process #${a.process_id}.`
        });
      }

      // Approved Leave Conflict Check
      const leave = leaveMap.get(userDateKey);
      if (leave) {
        conflicts.push({
          date: a.date,
          userId: a.user_id,
          employeeName: user?.name || `Employee #${a.user_id}`,
          conflictType: 'LEAVE_OVERLAP',
          severity: 'CRITICAL',
          description: `Assigned while on approved leave (${leave.leave_type}).`
        });
      }

      // Comp-Off Conflict Check
      const compOff = compoffMap.get(userDateKey);
      if (compOff) {
        conflicts.push({
          date: a.date,
          userId: a.user_id,
          employeeName: user?.name || `Employee #${a.user_id}`,
          conflictType: 'COMPOFF_OVERLAP',
          severity: 'CRITICAL',
          description: `Assigned while on approved compensatory off.`
        });
      }

      // Weekly Off Conflict Check
      const dateObj = new Date(a.date);
      const dow = dateObj.getDay();
      const userOffs = weeklyOffByUser.get(a.user_id) || [];
      for (const wo of userOffs) {
        if (wo.effective_from && wo.effective_from > a.date) continue;
        if (wo.effective_to && wo.effective_to < a.date) continue;

        if (['FIXED', 'MULTIPLE_FIXED'].includes(wo.off_type) && wo.day_of_week === dow) {
          conflicts.push({
            date: a.date,
            userId: a.user_id,
            employeeName: user?.name || `Employee #${a.user_id}`,
            conflictType: 'WEEKLY_OFF_OVERLAP',
            severity: 'CRITICAL',
            description: `Assigned on configured weekly off (${wo.day_name || DAY_NAMES[dow]}).`
          });
          break;
        } else if (wo.off_type === 'ROTATIONAL' && wo.day_of_week === dow) {
          conflicts.push({
            date: a.date,
            userId: a.user_id,
            employeeName: user?.name || `Employee #${a.user_id}`,
            conflictType: 'WEEKLY_OFF_OVERLAP',
            severity: 'CRITICAL',
            description: `Assigned on rotational weekly off (${wo.pattern || 'Pattern Cycle'}).`
          });
          break;
        }
      }

      // Pending leave warning
      const pendingLeave = pendingLeaveMap.get(userDateKey);
      if (pendingLeave) {
        conflicts.push({
          date: a.date,
          userId: a.user_id,
          employeeName: user?.name || `Employee #${a.user_id}`,
          conflictType: 'PENDING_LEAVE_RISK',
          severity: 'WARNING',
          description: `Employee has a pending leave request (${pendingLeave.leave_type}) covering this date.`
        });
      }
    });

    // 2. Check Consecutive Working Days (> 6 days streak)
    const datesByUser = new Map();
    assignments.forEach(a => {
      const list = datesByUser.get(a.user_id) || [];
      list.push(a.date);
      datesByUser.set(a.user_id, list);
    });

    datesByUser.forEach((datesList, userId) => {
      const user = employeeMap.get(userId);
      const sorted = [...new Set(datesList)].sort();
      let streak = 0;
      let lastDate = null;

      for (const d of sorted) {
        if (lastDate) {
          const diffDays = Math.round((new Date(d) - new Date(lastDate)) / (1000 * 60 * 60 * 24));
          if (diffDays === 1) {
            streak++;
          } else {
            streak = 1;
          }
        } else {
          streak = 1;
        }
        lastDate = d;

        if (streak > 6) {
          conflicts.push({
            date: d,
            userId,
            employeeName: user?.name || `Employee #${userId}`,
            conflictType: 'EXCESSIVE_CONSECUTIVE_DAYS',
            severity: 'WARNING',
            description: `Employee ${user?.name || userId} is scheduled for ${streak} consecutive days without a rest day on ${d}.`
          });
        }
      }
    });

    const hardViolations = conflicts.filter(c => c.severity === 'CRITICAL');
    const warnings = conflicts.filter(c => c.severity === 'WARNING');
    const suggestions = conflicts.filter(c => c.severity === 'SUGGESTION');

    return {
      conflicts,
      hardViolations,
      warnings,
      suggestions,
      hardViolationCount: hardViolations.length,
      warningCount: warnings.length,
      suggestionCount: suggestions.length,
      isValidForPublish: hardViolations.length === 0
    };
  }
};


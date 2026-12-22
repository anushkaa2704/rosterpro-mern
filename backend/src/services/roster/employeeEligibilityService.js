const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

export const employeeEligibilityService = {
  /**
   * Pre-index all employee availability constraints for fast in-memory evaluations
   */
  createAvailabilityIndex: ({
    weeklyOffs = [],
    approvedLeaves = [],
    pendingLeaves = [],
    approvedCompOffs = [],
    availabilityRestrictions = []
  }) => {
    const weeklyOffByUser = new Map();
    weeklyOffs.forEach(wo => {
      const list = weeklyOffByUser.get(wo.user_id) || [];
      list.push(wo);
      weeklyOffByUser.set(wo.user_id, list);
    });

    const leaveByUserAndDate = new Map();
    approvedLeaves.forEach(l => {
      const start = new Date(l.start_date);
      const end = new Date(l.end_date);
      let cur = new Date(start);
      while (cur <= end) {
        const dtStr = cur.toISOString().slice(0, 10);
        leaveByUserAndDate.set(`${l.user_id}_${dtStr}`, l);
        cur.setDate(cur.getDate() + 1);
      }
    });

    const pendingLeaveByUserAndDate = new Map();
    pendingLeaves.forEach(l => {
      const start = new Date(l.start_date);
      const end = new Date(l.end_date);
      let cur = new Date(start);
      while (cur <= end) {
        const dtStr = cur.toISOString().slice(0, 10);
        pendingLeaveByUserAndDate.set(`${l.user_id}_${dtStr}`, l);
        cur.setDate(cur.getDate() + 1);
      }
    });

    const compoffByUserAndDate = new Map();
    approvedCompOffs.forEach(co => {
      compoffByUserAndDate.set(`${co.user_id}_${co.requested_date}`, co);
    });

    const restrictionByUserAndDate = new Map();
    availabilityRestrictions.forEach(r => {
      const start = new Date(r.start_date);
      const end = new Date(r.end_date);
      let cur = new Date(start);
      while (cur <= end) {
        const dtStr = cur.toISOString().slice(0, 10);
        restrictionByUserAndDate.set(`${r.user_id}_${dtStr}`, r);
        cur.setDate(cur.getDate() + 1);
      }
    });

    return {
      weeklyOffByUser,
      leaveByUserAndDate,
      pendingLeaveByUserAndDate,
      compoffByUserAndDate,
      restrictionByUserAndDate
    };
  },

  /**
   * Check if an employee is eligible for a brand-process requirement on a specific date
   */
  checkEligibility: ({
    employee,
    date,
    dayOfWeek,
    brandId,
    processId,
    employeeAssignments = [],
    availabilityIndex,
    assignedEmployeesOnDate = new Set() // Set of user_ids already scheduled on this date
  }) => {
    // 1. Employee Active Status
    if (employee.status !== 'ACTIVE') {
      return { isEligible: false, reason: 'Employee is inactive', category: 'INACTIVE' };
    }

    // 2. Employment Joining Date
    if (employee.joining_date && employee.joining_date > date) {
      return { isEligible: false, reason: 'Date precedes employee joining date', category: 'PRE_JOINING' };
    }

    // 3. Double Booking Check (Already assigned to work on this date)
    if (assignedEmployeesOnDate.has(employee.id)) {
      return { isEligible: false, reason: 'Already assigned to work on this date', category: 'DOUBLE_BOOKING' };
    }

    // 4. Valid Brand-Process Assignment
    const validAssignment = employeeAssignments.find(ea => 
      ea.user_id === employee.id &&
      ea.brand_id === brandId &&
      ea.process_id === processId &&
      ea.status === 'ACTIVE' &&
      (!ea.start_date || ea.start_date <= date) &&
      (!ea.end_date || ea.end_date >= date)
    );

    if (!validAssignment) {
      return { isEligible: false, reason: 'No active brand/process assignment for this date', category: 'NO_ASSIGNMENT' };
    }

    const {
      weeklyOffByUser,
      leaveByUserAndDate,
      pendingLeaveByUserAndDate,
      compoffByUserAndDate,
      restrictionByUserAndDate
    } = availabilityIndex;

    const userDateKey = `${employee.id}_${date}`;

    // 5. Approved Leave Check
    const leave = leaveByUserAndDate.get(userDateKey);
    if (leave) {
      return {
        isEligible: false,
        reason: `On approved leave (${leave.leave_type})`,
        category: 'APPROVED_LEAVE',
        leaveDetails: leave
      };
    }

    // 6. Approved Comp-Off Check
    const compOff = compoffByUserAndDate.get(userDateKey);
    if (compOff) {
      return {
        isEligible: false,
        reason: `On approved compensatory off (${compOff.days_used} day)`,
        category: 'COMP_OFF',
        compOffDetails: compOff
      };
    }

    // 7. Weekly Off Check
    const userOffs = weeklyOffByUser.get(employee.id) || [];
    let isWeeklyOff = false;
    let weeklyOffReason = '';

    for (const wo of userOffs) {
      if (wo.effective_from && wo.effective_from > date) continue;
      if (wo.effective_to && wo.effective_to < date) continue;

      if (['FIXED', 'MULTIPLE_FIXED'].includes(wo.off_type)) {
        if (wo.day_of_week === dayOfWeek) {
          isWeeklyOff = true;
          weeklyOffReason = `Configured weekly off (${wo.day_name || DAY_NAMES[dayOfWeek]})`;
          break;
        }
      } else if (wo.off_type === 'ROTATIONAL') {
        if (wo.day_of_week === dayOfWeek) {
          isWeeklyOff = true;
          weeklyOffReason = `Rotational weekly off (${wo.pattern || 'Pattern Cycle'})`;
          break;
        }
      }
    }

    if (isWeeklyOff) {
      return {
        isEligible: false,
        reason: weeklyOffReason,
        category: 'WEEKLY_OFF'
      };
    }

    // 8. Active Restriction Check
    const restriction = restrictionByUserAndDate.get(userDateKey);
    if (restriction) {
      if (restriction.restriction_type === 'UNAVAILABLE') {
        return {
          isEligible: false,
          reason: `Availability restriction: ${restriction.description || 'Unavailable'}`,
          category: 'RESTRICTED'
        };
      }
    }

    // Check pending leave (does NOT block, but flagged)
    const pendingLeave = pendingLeaveByUserAndDate.get(userDateKey);

    return {
      isEligible: true,
      reason: 'Available and qualified for assignment',
      category: 'AVAILABLE',
      assignmentDetails: validAssignment,
      hasPendingLeave: Boolean(pendingLeave),
      pendingLeave: pendingLeave || null
    };
  }
};


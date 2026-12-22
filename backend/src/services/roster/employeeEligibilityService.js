const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

function idStr(val) {
  return val !== null && val !== undefined ? val.toString() : '';
}

function dateStr(val) {
  if (!val) return null;
  if (typeof val === 'string') return val.slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

export const employeeEligibilityService = {
  /**
   * Pre-index all employee availability constraints for fast in-memory evaluations.
   * Accepts either normalized snake_case records or raw Mongoose docs.
   */
  createAvailabilityIndex: ({
    weeklyOffs = [],
    approvedLeaves = [],
    pendingLeaves = [],
    approvedCompOffs = [],
    availabilityRestrictions = []
  }) => {
    const weeklyOffByUser = new Map();
    weeklyOffs.forEach((wo) => {
      const uid = idStr(wo.user_id ?? wo.userId);
      const list = weeklyOffByUser.get(uid) || [];
      list.push(wo);
      weeklyOffByUser.set(uid, list);
    });

    const leaveByUserAndDate = new Map();
    approvedLeaves.forEach((l) => {
      const uid = idStr(l.user_id ?? l.userId);
      const start = new Date(dateStr(l.start_date ?? l.startDate));
      const end = new Date(dateStr(l.end_date ?? l.endDate));
      const cur = new Date(start);
      while (cur <= end) {
        const dtStr = cur.toISOString().slice(0, 10);
        leaveByUserAndDate.set(`${uid}_${dtStr}`, l);
        cur.setDate(cur.getDate() + 1);
      }
    });

    const pendingLeaveByUserAndDate = new Map();
    pendingLeaves.forEach((l) => {
      const uid = idStr(l.user_id ?? l.userId);
      const start = new Date(dateStr(l.start_date ?? l.startDate));
      const end = new Date(dateStr(l.end_date ?? l.endDate));
      const cur = new Date(start);
      while (cur <= end) {
        const dtStr = cur.toISOString().slice(0, 10);
        pendingLeaveByUserAndDate.set(`${uid}_${dtStr}`, l);
        cur.setDate(cur.getDate() + 1);
      }
    });

    const compoffByUserAndDate = new Map();
    approvedCompOffs.forEach((co) => {
      const uid = idStr(co.user_id ?? co.userId);
      const reqDt = dateStr(co.requested_date ?? co.requestedDate);
      if (reqDt) {
        compoffByUserAndDate.set(`${uid}_${reqDt}`, co);
      }
    });

    const restrictionByUserAndDate = new Map();
    availabilityRestrictions.forEach((r) => {
      const uid = idStr(r.user_id ?? r.userId);
      const s = dateStr(r.start_date ?? r.startDate);
      const e = dateStr(r.end_date ?? r.endDate) || s;
      if (!s) return;
      const start = new Date(s);
      const end = new Date(e);
      const cur = new Date(start);
      while (cur <= end) {
        const dtStr = cur.toISOString().slice(0, 10);
        restrictionByUserAndDate.set(`${uid}_${dtStr}`, r);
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
    assignedEmployeesOnDate = new Set()
  }) => {
    const empId = idStr(employee.id ?? employee._id);
    const targetBrandId = idStr(brandId);
    const targetProcessId = idStr(processId);

    // 1. Employee Active Status
    if (employee.status !== 'ACTIVE') {
      return { isEligible: false, reason: 'Employee is inactive', category: 'INACTIVE' };
    }

    // 2. Employment Joining Date
    const joiningDate = dateStr(employee.joining_date ?? employee.joiningDate);
    if (joiningDate && joiningDate > date) {
      return { isEligible: false, reason: 'Date precedes employee joining date', category: 'PRE_JOINING' };
    }

    // 3. Double Booking Check (Already assigned to work on this date)
    if (assignedEmployeesOnDate.has(empId)) {
      return { isEligible: false, reason: 'Already assigned to work on this date', category: 'DOUBLE_BOOKING' };
    }

    // 4. Valid Brand-Process Assignment
    const validAssignment = employeeAssignments.find((ea) => {
      const eaUser = idStr(ea.user_id ?? ea.userId);
      const eaBrand = idStr(ea.brand_id ?? ea.brandId);
      const eaProc = idStr(ea.process_id ?? ea.processId);
      const startDt = dateStr(ea.start_date ?? ea.startDate);
      const endDt = dateStr(ea.end_date ?? ea.endDate);
      return (
        eaUser === empId &&
        eaBrand === targetBrandId &&
        eaProc === targetProcessId &&
        ea.status === 'ACTIVE' &&
        (!startDt || startDt <= date) &&
        (!endDt || endDt >= date)
      );
    });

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

    const userDateKey = `${empId}_${date}`;

    // 5. Approved Leave Check
    const leave = leaveByUserAndDate.get(userDateKey);
    if (leave) {
      return {
        isEligible: false,
        reason: `On approved leave (${leave.leave_type ?? leave.leaveType})`,
        category: 'APPROVED_LEAVE',
        leaveDetails: leave
      };
    }

    // 6. Approved Comp-Off Check
    const compOff = compoffByUserAndDate.get(userDateKey);
    if (compOff) {
      return {
        isEligible: false,
        reason: `On approved compensatory off (${compOff.days_used ?? compOff.daysUsed} day)`,
        category: 'COMP_OFF',
        compOffDetails: compOff
      };
    }

    // 7. Weekly Off Check
    const userOffs = weeklyOffByUser.get(empId) || [];
    let isWeeklyOff = false;
    let weeklyOffReason = '';

    for (const wo of userOffs) {
      const effFrom = dateStr(wo.effective_from ?? wo.effectiveFrom);
      const effTo = dateStr(wo.effective_to ?? wo.effectiveTo);
      const offType = wo.off_type ?? wo.offType;
      const woDow = wo.day_of_week ?? wo.dayOfWeek;
      const woDayName = wo.day_name ?? wo.dayName;

      if (effFrom && effFrom > date) continue;
      if (effTo && effTo < date) continue;

      if (['FIXED', 'MULTIPLE_FIXED'].includes(offType)) {
        if (woDow === dayOfWeek) {
          isWeeklyOff = true;
          weeklyOffReason = `Configured weekly off (${woDayName || DAY_NAMES[dayOfWeek]})`;
          break;
        }
      } else if (offType === 'ROTATIONAL') {
        if (woDow === dayOfWeek) {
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
      const rType = restriction.restriction_type ?? restriction.restrictionType;
      if (rType === 'UNAVAILABLE' || rType === 'UNAVAILABLE_DATE') {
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

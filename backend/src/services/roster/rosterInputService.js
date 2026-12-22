import mongoose from 'mongoose';
import {
  User,
  PodMembership,
  BrandProcess,
  EmployeeAssignment,
  OperatingSchedule,
  CalendarHoliday,
  CalendarDateOverride,
  WeeklyOff,
  CompOff,
  AvailabilityRestriction,
  LeaveRequest
} from '../../models/index.js';

function toDateStr(val) {
  if (!val) return null;
  if (typeof val === 'string') return val.slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

export const rosterInputService = {
  /**
   * Fetch all MongoDB data required for monthly roster generation in-memory.
   * Preserves the exact normalized object shape consumed by all roster algorithms.
   */
  fetchInputData: async ({ month, year, scope = 'ORGANIZATION', scopeId = null }) => {
    const [mYearStr, mMonthStr] = month.split('-');
    const mYear = parseInt(mYearStr, 10) || year;
    const mMonth = parseInt(mMonthStr, 10);
    const daysInMonth = new Date(mYear, mMonth, 0).getDate();
    const startDate = `${month}-01`;
    const endDate = `${month}-${String(daysInMonth).padStart(2, '0')}`;
    const validScopeId =
      scopeId && mongoose.Types.ObjectId.isValid(String(scopeId)) ? String(scopeId) : null;

    // 1. Fetch Active Employees
    const userFilter = { isActive: true, status: 'ACTIVE' };
    if (scope === 'POD' && validScopeId) {
      const podMemberIds = await PodMembership.distinct('userId', { podId: validScopeId });
      userFilter._id = { $in: podMemberIds };
    }

    const userDocs = await User.find(userFilter).sort({ name: 1 }).lean();
    const userObjectIds = userDocs.map((u) => u._id);

    const memberships = userObjectIds.length
      ? await PodMembership.find({ userId: { $in: userObjectIds } })
          .populate('podId', 'name')
          .lean()
      : [];
    const membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));

    const employees = userDocs.map((u) => {
      const id = u._id.toString();
      const m = membershipMap.get(id);
      return {
        id,
        employee_id: u.employeeId || null,
        name: u.name,
        email: u.email,
        role: u.role,
        status: u.status,
        joining_date: toDateStr(u.joiningDate),
        employment_type: u.employmentType,
        pod_id: m?.podId?._id?.toString() || (u.podId ? u.podId.toString() : null),
        pod_name: m?.podId?.name || null,
        is_lead: Boolean(m?.isLead || u.isLead)
      };
    });

    // 2. Fetch Brand Processes based on Scope
    const bpFilter = { status: 'ACTIVE' };
    if (scope === 'BRAND' && validScopeId) {
      bpFilter.brandId = validScopeId;
    } else if (scope === 'PROCESS' && validScopeId) {
      bpFilter.processId = validScopeId;
    } else if (scope === 'POD' && validScopeId) {
      const podMemberIds = await PodMembership.distinct('userId', { podId: validScopeId });
      const podBrandIds = podMemberIds.length
        ? await EmployeeAssignment.distinct('brandId', {
            userId: { $in: podMemberIds },
            status: 'ACTIVE'
          })
        : [];
      bpFilter.brandId = { $in: podBrandIds };
    }

    const bpDocs = await BrandProcess.find(bpFilter)
      .populate('brandId', 'name code status')
      .populate('processId', 'name code status')
      .lean();

    const brandProcesses = bpDocs
      .filter(
        (bp) =>
          bp.brandId &&
          bp.processId &&
          bp.brandId.status === 'ACTIVE' &&
          bp.processId.status === 'ACTIVE'
      )
      .map((bp) => ({
        id: bp._id.toString(),
        brand_id: bp.brandId._id.toString(),
        process_id: bp.processId._id.toString(),
        brand_name: bp.brandId.name,
        brand_code: bp.brandId.code,
        process_name: bp.processId.name,
        process_code: bp.processId.code,
        min_staffing: bp.minStaffing ?? 1,
        target_staffing: bp.targetStaffing ?? 2,
        max_staffing: bp.maxStaffing ?? 5,
        continuous_coverage: bp.continuousCoverage ? 1 : 0,
        operating_hours: bp.operatingHours,
        calendar_type: bp.calendarType
      }))
      .sort((a, b) => {
        const brandCmp = a.brand_name.localeCompare(b.brand_name);
        return brandCmp !== 0 ? brandCmp : a.process_name.localeCompare(b.process_name);
      });

    const bpObjectIds = brandProcesses.map((bp) => bp.id);

    // 3–10. Fetch Assignments, Schedules, Holidays, Overrides, Weekly Offs, Leaves, Comp-Offs, Restrictions
    const [
      assignmentDocs,
      scheduleDocs,
      holidayDocs,
      overrideDocs,
      weeklyOffDocs,
      compOffDocs,
      restrictionDocs
    ] = await Promise.all([
      EmployeeAssignment.find({
        status: 'ACTIVE',
        $and: [
          { $or: [{ startDate: null }, { startDate: { $exists: false } }, { startDate: { $lte: endDate } }] },
          { $or: [{ endDate: null }, { endDate: { $exists: false } }, { endDate: { $gte: startDate } }] }
        ]
      }).lean(),
      bpObjectIds.length
        ? OperatingSchedule.find({ brandProcessId: { $in: bpObjectIds } }).lean()
        : [],
      bpObjectIds.length
        ? CalendarHoliday.find({
            $or: [
              { brandProcessId: { $in: bpObjectIds } },
              { brandProcessId: null }
            ],
            holidayDate: { $gte: startDate, $lte: endDate }
          }).lean()
        : [],
      bpObjectIds.length
        ? CalendarDateOverride.find({
            brandProcessId: { $in: bpObjectIds },
            overrideDate: { $gte: startDate, $lte: endDate }
          }).lean()
        : [],
      userObjectIds.length
        ? WeeklyOff.find({
            userId: { $in: userObjectIds },
            isActive: true,
            $and: [
              { $or: [{ effectiveFrom: null }, { effectiveFrom: { $lte: endDate } }] },
              { $or: [{ effectiveTo: null }, { effectiveTo: { $exists: false } }, { effectiveTo: { $gte: startDate } }] }
            ]
          }).lean()
        : [],
      userObjectIds.length
        ? CompOff.find({
            userId: { $in: userObjectIds },
            entryType: 'USAGE',
            status: 'APPROVED',
            requestedDate: { $gte: startDate, $lte: endDate }
          }).lean()
        : [],
      userObjectIds.length
        ? AvailabilityRestriction.find({
            userId: { $in: userObjectIds },
            isActive: true,
            startDate: { $lte: endDate },
            $or: [{ endDate: null }, { endDate: { $exists: false } }, { endDate: { $gte: startDate } }]
          }).lean()
        : []
    ]);

    const employeeAssignments = assignmentDocs.map((ea) => ({
      id: ea._id.toString(),
      user_id: ea.userId.toString(),
      brand_id: ea.brandId.toString(),
      process_id: ea.processId.toString(),
      assignment_type: ea.assignmentType,
      is_primary: ea.isPrimary ? 1 : 0,
      start_date: toDateStr(ea.startDate),
      end_date: toDateStr(ea.endDate),
      status: ea.status
    }));

    const operatingSchedules = scheduleDocs.map((s) => ({
      id: s._id.toString(),
      brand_process_id: s.brandProcessId.toString(),
      day_of_week: s.dayOfWeek,
      day_name: s.dayName,
      is_open: s.isOpen ? 1 : 0,
      open_time: s.openTime,
      close_time: s.closeTime,
      required_staffing: s.requiredStaffing
    }));

    const calendarHolidays = holidayDocs.map((h) => ({
      id: h._id.toString(),
      brand_process_id: h.brandProcessId ? h.brandProcessId.toString() : null,
      holiday_date: toDateStr(h.holidayDate),
      name: h.name,
      is_closed: h.isClosed ? 1 : 0,
      open_time: h.openTime,
      close_time: h.closeTime,
      required_staffing: h.requiredStaffing
    }));

    const calendarOverrides = overrideDocs.map((o) => ({
      id: o._id.toString(),
      brand_process_id: o.brandProcessId.toString(),
      override_date: toDateStr(o.overrideDate),
      override_type: o.overrideType,
      is_open: o.isOpen ? 1 : 0,
      open_time: o.openTime,
      close_time: o.closeTime,
      required_staffing: o.requiredStaffing,
      reason: o.reason
    }));

    const weeklyOffs = weeklyOffDocs.map((w) => ({
      id: w._id.toString(),
      user_id: w.userId.toString(),
      off_type: w.offType,
      day_of_week: w.dayOfWeek,
      day_name: w.dayName,
      pattern: w.pattern,
      effective_from: toDateStr(w.effectiveFrom),
      effective_to: toDateStr(w.effectiveTo),
      is_active: w.isActive ? 1 : 0
    }));

    // Fetch Approved & Pending Leaves from MongoDB
    let approvedLeaves = [];
    let pendingLeaves = [];
    if (userObjectIds.length > 0) {
      const leaveDocs = await LeaveRequest.find({
        userId: { $in: userObjectIds },
        status: { $in: ['APPROVED', 'PENDING'] },
        startDate: { $lte: endDate },
        endDate: { $gte: startDate }
      }).lean();

      const normalized = leaveDocs.map((l) => ({
        id: l._id.toString(),
        user_id: l.userId.toString(),
        leave_type: l.leaveType,
        start_date: toDateStr(l.startDate),
        end_date: toDateStr(l.endDate),
        duration_days: l.durationDays,
        is_half_day: l.isHalfDay ? 1 : 0,
        half_day_period: l.halfDayPeriod || null,
        status: l.status,
        reason: l.reason
      }));

      approvedLeaves = normalized.filter((l) => l.status === 'APPROVED');
      pendingLeaves = normalized.filter((l) => l.status === 'PENDING');
    }

    const approvedCompOffs = compOffDocs.map((c) => ({
      id: c._id.toString(),
      user_id: c.userId.toString(),
      requested_date: toDateStr(c.requestedDate),
      days_used: c.daysUsed
    }));

    const availabilityRestrictions = restrictionDocs.map((r) => ({
      id: r._id.toString(),
      user_id: r.userId.toString(),
      restriction_type: r.restrictionType,
      start_date: toDateStr(r.startDate),
      end_date: toDateStr(r.endDate || r.startDate),
      start_time: r.startTime,
      end_time: r.endTime,
      description: r.description
    }));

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
        id: validScopeId
      },
      employees,
      brandProcesses,
      employeeAssignments,
      operatingSchedules,
      calendarHolidays,
      calendarOverrides,
      weeklyOffs,
      approvedLeaves,
      pendingLeaves,
      approvedCompOffs,
      availabilityRestrictions
    };
  },

  /**
   * Pre-generation validation of input data (pure in-memory)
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

    if (!employees || employees.length === 0) {
      errors.push('No active employees found in the selected scope.');
    }

    if (!brandProcesses || brandProcesses.length === 0) {
      errors.push('No active brand processes found matching the selected scope.');
    } else {
      brandProcesses.forEach((bp) => {
        const assigned = employeeAssignments.filter(
          (ea) => ea.brand_id === bp.brand_id && ea.process_id === bp.process_id
        );
        if (assigned.length === 0) {
          warnings.push(
            `Brand Process "${bp.brand_name} - ${bp.process_name}" has 0 assigned employees. Will be flagged as an unstaffed coverage gap.`
          );
        } else if (assigned.length < bp.min_staffing) {
          warnings.push(
            `Brand Process "${bp.brand_name} - ${bp.process_name}" has only ${assigned.length} assigned employee(s), while minimum required staffing is ${bp.min_staffing}. Potential coverage deficit expected.`
          );
        }

        const sched = operatingSchedules.filter((s) => s.brand_process_id === bp.id);
        if (sched.length === 0) {
          warnings.push(
            `Brand Process "${bp.brand_name} - ${bp.process_name}" has no customized operating schedule. Will fallback to default Monday-Saturday schedule.`
          );
        }
      });
    }

    const employeesWithoutWeeklyOff = employees.filter((e) => {
      const offs = inputData.weeklyOffs.filter((w) => w.user_id === e.id);
      return offs.length === 0;
    });
    if (employeesWithoutWeeklyOff.length > 0) {
      warnings.push(
        `${employeesWithoutWeeklyOff.length} employee(s) have no explicit weekly off configured. Default Sunday off will be applied.`
      );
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

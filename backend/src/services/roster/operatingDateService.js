import {
  OperatingSchedule,
  CalendarHoliday,
  CalendarDateOverride
} from '../../models/index.js';

const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

function idStr(val) {
  return val !== null && val !== undefined ? val.toString() : '';
}

export const operatingDateService = {
  /**
   * Load schedules, holidays, and overrides via Mongoose find() calls.
   */
  fetchCalendarData: async ({ brandProcessIds = [], startDate, endDate }) => {
    if (!brandProcessIds.length) {
      return { operatingSchedules: [], calendarHolidays: [], calendarOverrides: [] };
    }

    const [scheduleDocs, holidayDocs, overrideDocs] = await Promise.all([
      OperatingSchedule.find({ brandProcessId: { $in: brandProcessIds } }).lean(),
      CalendarHoliday.find({
        $or: [{ brandProcessId: { $in: brandProcessIds } }, { brandProcessId: null }],
        holidayDate: { $gte: startDate, $lte: endDate }
      }).lean(),
      CalendarDateOverride.find({
        brandProcessId: { $in: brandProcessIds },
        overrideDate: { $gte: startDate, $lte: endDate }
      }).lean()
    ]);

    return {
      operatingSchedules: scheduleDocs.map((s) => ({
        id: s._id.toString(),
        brand_process_id: s.brandProcessId.toString(),
        day_of_week: s.dayOfWeek,
        day_name: s.dayName,
        is_open: s.isOpen ? 1 : 0,
        open_time: s.openTime,
        close_time: s.closeTime,
        required_staffing: s.requiredStaffing
      })),
      calendarHolidays: holidayDocs.map((h) => ({
        id: h._id.toString(),
        brand_process_id: h.brandProcessId ? h.brandProcessId.toString() : null,
        holiday_date: h.holidayDate,
        name: h.name,
        is_closed: h.isClosed ? 1 : 0,
        open_time: h.openTime,
        close_time: h.closeTime,
        required_staffing: h.requiredStaffing
      })),
      calendarOverrides: overrideDocs.map((o) => ({
        id: o._id.toString(),
        brand_process_id: o.brandProcessId.toString(),
        override_date: o.overrideDate,
        override_type: o.overrideType,
        is_open: o.isOpen ? 1 : 0,
        open_time: o.openTime,
        close_time: o.closeTime,
        required_staffing: o.requiredStaffing,
        reason: o.reason
      }))
    };
  },

  /**
   * Calculate all daily operating requirements for all brand-processes in the target month.
   * Priority order unchanged: override -> holiday -> weekly schedule -> default fallback.
   */
  calculateOperatingRequirements: ({
    brandProcesses,
    period,
    operatingSchedules = [],
    calendarHolidays = [],
    calendarOverrides = []
  }) => {
    const { month, year, daysInMonth } = period;
    const requirements = [];

    // Index lookup structures for O(1) matching
    const scheduleByBPAndDOW = new Map();
    operatingSchedules.forEach((s) => {
      const bpId = idStr(s.brand_process_id ?? s.brandProcessId);
      const dow = s.day_of_week ?? s.dayOfWeek;
      scheduleByBPAndDOW.set(`${bpId}_${dow}`, s);
    });

    const holidayByBPAndDate = new Map();
    const globalHolidayByDate = new Map();
    calendarHolidays.forEach((h) => {
      const bpId = h.brand_process_id ?? h.brandProcessId;
      const hDate = h.holiday_date ?? h.holidayDate;
      if (bpId) {
        holidayByBPAndDate.set(`${idStr(bpId)}_${hDate}`, h);
      } else {
        globalHolidayByDate.set(hDate, h);
      }
    });

    const overrideByBPAndDate = new Map();
    calendarOverrides.forEach((o) => {
      const bpId = idStr(o.brand_process_id ?? o.brandProcessId);
      const oDate = o.override_date ?? o.overrideDate;
      overrideByBPAndDate.set(`${bpId}_${oDate}`, o);
    });

    brandProcesses.forEach((bp) => {
      const bpId = idStr(bp.id ?? bp._id);
      const is365Days =
        bp.continuous_coverage === 1 ||
        bp.continuous_coverage === true ||
        bp.continuousCoverage === true ||
        (bp.calendar_type ?? bp.calendarType) === '365_DAYS';
      const minStaffing = bp.min_staffing ?? bp.minStaffing ?? 1;
      const targetStaffingBase = bp.target_staffing ?? bp.targetStaffing ?? 2;

      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${month}-${String(day).padStart(2, '0')}`;
        const dateObj = new Date(year, period.monthNumber - 1, day);
        const dow = dateObj.getDay();
        const dayName = DAY_NAMES[dow];

        const override = overrideByBPAndDate.get(`${bpId}_${dateStr}`);
        const holiday =
          holidayByBPAndDate.get(`${bpId}_${dateStr}`) || globalHolidayByDate.get(dateStr);
        const weeklySched = scheduleByBPAndDOW.get(`${bpId}_${dow}`);

        let isOpen = true;
        let openTime = '09:00';
        let closeTime = '18:00';
        let requiredStaffing = minStaffing;
        let targetStaffing = targetStaffingBase;
        let status = 'NORMAL';
        let label = 'Normal Operating Day';
        let reason = null;

        // 1. DATE OVERRIDE (HIGHEST PRIORITY)
        if (override) {
          isOpen = Boolean(override.is_open ?? override.isOpen);
          status = 'SPECIAL_OVERRIDE';
          openTime = isOpen ? override.open_time ?? override.openTime ?? '09:00' : '00:00';
          closeTime = isOpen ? override.close_time ?? override.closeTime ?? '18:00' : '00:00';
          requiredStaffing = isOpen
            ? override.required_staffing ?? override.requiredStaffing ?? minStaffing
            : 0;
          targetStaffing = isOpen ? Math.max(requiredStaffing, targetStaffingBase) : 0;
          label = `Special Override: ${override.override_type ?? override.overrideType ?? 'Custom'}`;
          reason = override.reason || 'Management override';
        }
        // 2. PUBLIC HOLIDAY (SECOND PRIORITY)
        else if (holiday) {
          const isClosed = !is365Days && Boolean(holiday.is_closed ?? holiday.isClosed);
          isOpen = !isClosed;
          status = isClosed ? 'HOLIDAY_CLOSED' : 'HOLIDAY_OPEN';
          openTime = !isClosed ? holiday.open_time ?? holiday.openTime ?? '09:00' : '00:00';
          closeTime = !isClosed ? holiday.close_time ?? holiday.closeTime ?? '18:00' : '00:00';
          requiredStaffing = !isClosed
            ? holiday.required_staffing ?? holiday.requiredStaffing ?? minStaffing
            : 0;
          targetStaffing = !isClosed ? Math.max(requiredStaffing, targetStaffingBase) : 0;
          label = `Public Holiday: ${holiday.name}`;
          reason = isClosed
            ? `Closed for ${holiday.name}`
            : `Special Holiday Operations for ${holiday.name}`;
        }
        // 3. WEEKLY OPERATING SCHEDULE (FALLBACK)
        else if (weeklySched) {
          isOpen = Boolean(weeklySched.is_open ?? weeklySched.isOpen);
          status = isOpen ? 'NORMAL' : 'WEEKLY_OFF';
          openTime = isOpen ? weeklySched.open_time ?? weeklySched.openTime ?? '09:00' : '00:00';
          closeTime = isOpen ? weeklySched.close_time ?? weeklySched.closeTime ?? '18:00' : '00:00';
          requiredStaffing = isOpen
            ? weeklySched.required_staffing ?? weeklySched.requiredStaffing ?? minStaffing
            : 0;
          targetStaffing = isOpen ? targetStaffingBase : 0;
          label = isOpen ? 'Normal Schedule' : `${dayName} Closed`;
          reason = isOpen ? null : `Weekly operational closure on ${dayName}`;
        }
        // 4. DEFAULT CONSERVATIVE FALLBACK
        else if (is365Days) {
          isOpen = true;
          status = 'NORMAL';
          openTime = '09:00';
          closeTime = '18:00';
          requiredStaffing = minStaffing;
          targetStaffing = targetStaffingBase;
          label = 'Continuous Coverage';
          reason = null;
        } else {
          isOpen = dow !== 0;
          status = isOpen ? 'NORMAL' : 'WEEKLY_OFF';
          openTime = isOpen ? '09:00' : '00:00';
          closeTime = isOpen ? '18:00' : '00:00';
          requiredStaffing = isOpen ? minStaffing : 0;
          targetStaffing = isOpen ? targetStaffingBase : 0;
          label = isOpen ? 'Standard Weekday' : 'Sunday Closed';
          reason = isOpen ? null : 'Standard Sunday closure';
        }

        requirements.push({
          date: dateStr,
          day,
          dayOfWeek: dow,
          dayName,
          brandProcessId: bpId,
          brandId: idStr(bp.brand_id ?? bp.brandId),
          brandName: bp.brand_name ?? bp.brandName,
          brandCode: bp.brand_code ?? bp.brandCode,
          processId: idStr(bp.process_id ?? bp.processId),
          processName: bp.process_name ?? bp.processName,
          processCode: bp.process_code ?? bp.processCode,
          isOpen,
          openTime,
          closeTime,
          requiredStaffing,
          targetStaffing,
          status,
          label,
          reason
        });
      }
    });

    return requirements;
  }
};

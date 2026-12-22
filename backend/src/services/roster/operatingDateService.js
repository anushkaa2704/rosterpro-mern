const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

export const operatingDateService = {
  /**
   * Calculate all daily operating requirements for all brand-processes in the target month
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
    operatingSchedules.forEach(s => {
      const key = `${s.brand_process_id}_${s.day_of_week}`;
      scheduleByBPAndDOW.set(key, s);
    });

    const holidayByBPAndDate = new Map();
    const globalHolidayByDate = new Map();
    calendarHolidays.forEach(h => {
      if (h.brand_process_id) {
        holidayByBPAndDate.set(`${h.brand_process_id}_${h.holiday_date}`, h);
      } else {
        globalHolidayByDate.set(h.holiday_date, h);
      }
    });

    const overrideByBPAndDate = new Map();
    calendarOverrides.forEach(o => {
      const key = `${o.brand_process_id}_${o.override_date}`;
      overrideByBPAndDate.set(key, o);
    });

    brandProcesses.forEach(bp => {
      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${month}-${String(day).padStart(2, '0')}`;
        const dateObj = new Date(year, period.monthNumber - 1, day);
        const dow = dateObj.getDay(); // 0=Sun..6=Sat
        const dayName = DAY_NAMES[dow];

        const override = overrideByBPAndDate.get(`${bp.id}_${dateStr}`);
        const holiday = holidayByBPAndDate.get(`${bp.id}_${dateStr}`) || globalHolidayByDate.get(dateStr);
        const weeklySched = scheduleByBPAndDOW.get(`${bp.id}_${dow}`);

        let isOpen = true;
        let openTime = '09:00';
        let closeTime = '18:00';
        let requiredStaffing = bp.min_staffing;
        let targetStaffing = bp.target_staffing;
        let status = 'NORMAL';
        let label = 'Normal Operating Day';
        let reason = null;

        // 1. DATE OVERRIDE (HIGHEST PRIORITY)
        if (override) {
          isOpen = Boolean(override.is_open);
          status = 'SPECIAL_OVERRIDE';
          openTime = isOpen ? (override.open_time || '09:00') : '00:00';
          closeTime = isOpen ? (override.close_time || '18:00') : '00:00';
          requiredStaffing = isOpen ? (override.required_staffing ?? bp.min_staffing) : 0;
          targetStaffing = isOpen ? Math.max(requiredStaffing, bp.target_staffing) : 0;
          label = `Special Override: ${override.override_type || 'Custom'}`;
          reason = override.reason || 'Management override';
        }
        // 2. PUBLIC HOLIDAY (SECOND PRIORITY)
        else if (holiday) {
          const is365Days = bp.continuous_coverage === 1 || bp.calendar_type === '365_DAYS';
          const isClosed = !is365Days && Boolean(holiday.is_closed);
          isOpen = !isClosed;
          status = isClosed ? 'HOLIDAY_CLOSED' : 'HOLIDAY_OPEN';
          openTime = !isClosed ? (holiday.open_time || '09:00') : '00:00';
          closeTime = !isClosed ? (holiday.close_time || '18:00') : '00:00';
          requiredStaffing = !isClosed ? (holiday.required_staffing ?? bp.min_staffing) : 0;
          targetStaffing = !isClosed ? Math.max(requiredStaffing, bp.target_staffing) : 0;
          label = `Public Holiday: ${holiday.name}`;
          reason = isClosed ? `Closed for ${holiday.name}` : `Special Holiday Operations for ${holiday.name}`;
        }
        // 3. WEEKLY OPERATING SCHEDULE (FALLBACK)
        else if (weeklySched) {
          isOpen = Boolean(weeklySched.is_open);
          status = isOpen ? 'NORMAL' : 'WEEKLY_OFF';
          openTime = isOpen ? (weeklySched.open_time || '09:00') : '00:00';
          closeTime = isOpen ? (weeklySched.close_time || '18:00') : '00:00';
          requiredStaffing = isOpen ? (weeklySched.required_staffing ?? bp.min_staffing) : 0;
          targetStaffing = isOpen ? bp.target_staffing : 0;
          label = isOpen ? 'Normal Schedule' : `${dayName} Closed`;
          reason = isOpen ? null : `Weekly operational closure on ${dayName}`;
        }
        // 4. DEFAULT CONSERVATIVE FALLBACK (Continuous for 365_DAYS, otherwise Sunday closed)
        else {
          if (bp.continuous_coverage === 1 || bp.calendar_type === '365_DAYS') {
            isOpen = true;
            status = 'NORMAL';
            openTime = '09:00';
            closeTime = '18:00';
            requiredStaffing = bp.min_staffing;
            targetStaffing = bp.target_staffing;
            label = 'Continuous Coverage';
            reason = null;
          } else {
            isOpen = dow !== 0; // Closed on Sunday by default
            status = isOpen ? 'NORMAL' : 'WEEKLY_OFF';
            openTime = isOpen ? '09:00' : '00:00';
            closeTime = isOpen ? '18:00' : '00:00';
            requiredStaffing = isOpen ? bp.min_staffing : 0;
            targetStaffing = isOpen ? bp.target_staffing : 0;
            label = isOpen ? 'Standard Weekday' : 'Sunday Closed';
            reason = isOpen ? null : 'Standard Sunday closure';
          }
        }

        requirements.push({
          date: dateStr,
          day,
          dayOfWeek: dow,
          dayName,
          brandProcessId: bp.id,
          brandId: bp.brand_id,
          brandName: bp.brand_name,
          brandCode: bp.brand_code,
          processId: bp.process_id,
          processName: bp.process_name,
          processCode: bp.process_code,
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


import { query } from '../database/db.js';
import { logAuditEvent } from '../middleware/rbac.js';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Helper to resolve brand_process record from processId param and optional brandId query
 */
function resolveBrandProcess(paramId, brandIdQuery) {
  const numericId = parseInt(paramId, 10);
  if (!numericId) return null;

  // 1. Check if numericId matches a brand_processes.id directly
  let bp = query.get(`
    SELECT 
      bp.*,
      b.name AS brand_name,
      b.code AS brand_code,
      b.status AS brand_status,
      p.name AS process_name,
      p.code AS process_code,
      p.status AS process_status
    FROM brand_processes bp
    JOIN brands b ON bp.brand_id = b.id
    JOIN processes p ON bp.process_id = p.id
    WHERE bp.id = ?
  `, [numericId]);

  if (bp) return bp;

  // 2. If brandIdQuery is supplied, treat numericId as process_id
  if (brandIdQuery) {
    const brandId = parseInt(brandIdQuery, 10);
    bp = query.get(`
      SELECT 
        bp.*,
        b.name AS brand_name,
        b.code AS brand_code,
        b.status AS brand_status,
        p.name AS process_name,
        p.code AS process_code,
        p.status AS process_status
      FROM brand_processes bp
      JOIN brands b ON bp.brand_id = b.id
      JOIN processes p ON bp.process_id = p.id
      WHERE bp.brand_id = ? AND bp.process_id = ?
    `, [brandId, numericId]);
    if (bp) return bp;
  }

  // 3. Check if numericId is a process_id and pick the first active brand_process
  bp = query.get(`
    SELECT 
      bp.*,
      b.name AS brand_name,
      b.code AS brand_code,
      b.status AS brand_status,
      p.name AS process_name,
      p.code AS process_code,
      p.status AS process_status
    FROM brand_processes bp
    JOIN brands b ON bp.brand_id = b.id
    JOIN processes p ON bp.process_id = p.id
    WHERE bp.process_id = ?
    ORDER BY bp.id ASC
    LIMIT 1
  `, [numericId]);

  return bp;
}

export const calendarController = {
  /**
   * Get Operating Calendar Configuration for a Brand-Process
   * Returns weekly 7-day schedule, public holidays, date overrides, and staffing rules
   */
  getCalendar: (req, res) => {
    try {
      const bp = resolveBrandProcess(req.params.processId, req.query.brandId);
      if (!bp) {
        return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });
      }

      // Check RBAC for Employee
      if (req.user.role === 'EMPLOYEE') {
        const assigned = query.get(`
          SELECT id FROM employee_assignments 
          WHERE user_id = ? AND brand_id = ? AND process_id = ? AND status = 'ACTIVE'
        `, [req.user.id, bp.brand_id, bp.process_id]);
        if (!assigned) {
          return res.status(403).json({ success: false, message: 'You are not assigned to this brand process calendar.' });
        }
      }

      // 7-day weekly schedule
      const rawSchedule = query.all(`
        SELECT 
          id,
          brand_process_id,
          day_of_week,
          is_open,
          open_time,
          close_time,
          required_staffing
        FROM operating_schedules
        WHERE brand_process_id = ?
        ORDER BY day_of_week ASC
      `, [bp.id]);

      const weeklySchedule = (rawSchedule.length === 7 ? rawSchedule : []).map(item => ({
        ...item,
        is_open: Boolean(item.is_open),
        day_name: DAY_NAMES[item.day_of_week]
      }));

      // Public holidays applicable to this brand process or brand
      const holidays = query.all(`
        SELECT 
          id,
          brand_id,
          brand_process_id,
          name,
          holiday_date,
          is_closed,
          open_time,
          close_time,
          required_staffing,
          description,
          created_at
        FROM calendar_holidays
        WHERE brand_process_id = ? OR brand_id = ? OR (brand_id IS NULL AND brand_process_id IS NULL)
        ORDER BY holiday_date ASC
      `, [bp.id, bp.brand_id]).map(h => ({
        ...h,
        is_closed: Boolean(h.is_closed)
      }));

      // Date overrides for this specific brand process
      const overrides = query.all(`
        SELECT 
          id,
          brand_process_id,
          override_date,
          override_type,
          is_open,
          open_time,
          close_time,
          required_staffing,
          reason,
          created_at
        FROM calendar_date_overrides
        WHERE brand_process_id = ?
        ORDER BY override_date ASC
      `, [bp.id]).map(o => ({
        ...o,
        is_open: Boolean(o.is_open)
      }));

      return res.json({
        success: true,
        brandProcess: bp,
        weeklySchedule,
        holidays,
        overrides
      });
    } catch (error) {
      console.error('[calendarController.getCalendar Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve calendar configuration.' });
    }
  },

  /**
   * Update Weekly Operating Schedule & Staffing Rules
   * Admin only
   */
  updateWeeklySchedule: (req, res) => {
    try {
      const bp = resolveBrandProcess(req.params.processId, req.query.brandId);
      if (!bp) {
        return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });
      }

      const { schedule, staffing } = req.body;

      // Optional staffing update validation
      if (staffing) {
        const { min_staffing, target_staffing, max_staffing, continuous_coverage } = staffing;
        let minStaff = min_staffing !== undefined ? parseInt(min_staffing, 10) : bp.min_staffing;
        let targetStaff = target_staffing !== undefined ? parseInt(target_staffing, 10) : bp.target_staffing;
        let maxStaff = max_staffing !== undefined && max_staffing !== null && max_staffing !== '' ? parseInt(max_staffing, 10) : bp.max_staffing;

        if (isNaN(minStaff) || minStaff < 0) {
          return res.status(400).json({ success: false, message: 'Minimum staffing must be non-negative.' });
        }
        if (isNaN(targetStaff) || targetStaff < minStaff) {
          return res.status(400).json({ success: false, message: 'Target staffing must be greater than or equal to minimum staffing.' });
        }
        if (maxStaff !== null) {
          if (isNaN(maxStaff) || maxStaff < targetStaff) {
            return res.status(400).json({ success: false, message: 'Maximum staffing cannot be less than target staffing.' });
          }
          if (minStaff > maxStaff) {
            return res.status(400).json({ success: false, message: 'Minimum staffing cannot exceed maximum staffing.' });
          }
        }

        query.run(`
          UPDATE brand_processes
          SET min_staffing = ?, target_staffing = ?, max_staffing = ?, continuous_coverage = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `, [
          minStaff,
          targetStaff,
          maxStaff,
          continuous_coverage !== undefined ? (continuous_coverage ? 1 : 0) : bp.continuous_coverage,
          bp.id
        ]);
      }

      // Schedule update validation and write
      if (Array.isArray(schedule) && schedule.length > 0) {
        for (const day of schedule) {
          const dayOfWeek = parseInt(day.day_of_week, 10);
          if (isNaN(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
            return res.status(400).json({ success: false, message: 'Invalid day_of_week index (0=Sun..6=Sat).' });
          }

          const isOpen = day.is_open ? 1 : 0;
          const openTime = isOpen ? (day.open_time || '09:00') : '00:00';
          const closeTime = isOpen ? (day.close_time || '18:00') : '00:00';
          const reqStaff = isOpen ? (parseInt(day.required_staffing, 10) || 1) : 0;

          // Check if day exists
          const existingDay = query.get(`
            SELECT id FROM operating_schedules 
            WHERE brand_process_id = ? AND day_of_week = ?
          `, [bp.id, dayOfWeek]);

          if (existingDay) {
            query.run(`
              UPDATE operating_schedules
              SET day_name = ?, is_open = ?, open_time = ?, close_time = ?, required_staffing = ?
              WHERE id = ?
            `, [DAY_NAMES[dayOfWeek], isOpen, openTime, closeTime, reqStaff, existingDay.id]);
          } else {
            query.run(`
              INSERT INTO operating_schedules (brand_process_id, day_of_week, day_name, is_open, open_time, close_time, required_staffing)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `, [bp.id, dayOfWeek, DAY_NAMES[dayOfWeek], isOpen, openTime, closeTime, reqStaff]);
          }
        }
      }

      logAuditEvent(
        req.user.id,
        'UPDATE_CALENDAR_SCHEDULE',
        `Updated weekly operating schedule for ${bp.brand_name} - ${bp.process_name}`
      );

      return res.json({
        success: true,
        message: 'Weekly operating schedule updated successfully.'
      });
    } catch (error) {
      console.error('[calendarController.updateWeeklySchedule Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update weekly schedule.' });
    }
  },

  /**
   * Visual Monthly Calendar Preview
   * Resolves exact operational status per date using strict precedence:
   * 1. Special Date Overrides (HIGHEST PRIORITY)
   * 2. Public Holidays (SECOND PRIORITY)
   * 3. Weekly Schedule (FALLBACK / NORMAL)
   */
  getCalendarPreview: (req, res) => {
    try {
      const bp = resolveBrandProcess(req.params.processId, req.query.brandId);
      if (!bp) {
        return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });
      }

      // Target month e.g. '2026-11'
      const targetMonth = req.query.month || new Date().toISOString().slice(0, 7);
      const [yearStr, monthStr] = targetMonth.split('-');
      const year = parseInt(yearStr, 10);
      const month = parseInt(monthStr, 10); // 1-12

      if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
        return res.status(400).json({ success: false, message: "Invalid month format. Expected 'YYYY-MM'." });
      }

      // Calculate number of days in month
      const daysInMonth = new Date(year, month, 0).getDate();

      // Fetch weekly schedule
      const weeklySchedules = query.all(`
        SELECT day_of_week, is_open, open_time, close_time, required_staffing
        FROM operating_schedules
        WHERE brand_process_id = ?
      `, [bp.id]);
      const scheduleMap = {};
      weeklySchedules.forEach(s => {
        scheduleMap[s.day_of_week] = {
          is_open: Boolean(s.is_open),
          open_time: s.open_time,
          close_time: s.close_time,
          required_staffing: s.required_staffing
        };
      });

      // Fetch holidays in this month
      const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
      const holidays = query.all(`
        SELECT name, holiday_date, is_closed, open_time, close_time, required_staffing, description
        FROM calendar_holidays
        WHERE (brand_process_id = ? OR brand_id = ? OR (brand_id IS NULL AND brand_process_id IS NULL))
          AND holiday_date LIKE ?
      `, [bp.id, bp.brand_id, `${monthPrefix}%`]);
      const holidayMap = {};
      holidays.forEach(h => {
        holidayMap[h.holiday_date] = h;
      });

      // Fetch overrides in this month
      const overrides = query.all(`
        SELECT override_date, override_type, is_open, open_time, close_time, required_staffing, reason
        FROM calendar_date_overrides
        WHERE brand_process_id = ? AND override_date LIKE ?
      `, [bp.id, `${monthPrefix}%`]);
      const overrideMap = {};
      overrides.forEach(o => {
        overrideMap[o.override_date] = o;
      });

      let operatingDaysCount = 0;
      let closedDaysCount = 0;
      let weeklyOffCount = 0;
      let holidaysCount = 0;
      let overridesCount = 0;
      let totalRequiredStaffingSlots = 0;

      const days = [];

      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
        const dateObj = new Date(year, month - 1, day);
        const dayOfWeek = dateObj.getDay(); // 0=Sun..6=Sat
        const dayName = DAY_NAMES[dayOfWeek];

        let resolved = {
          date: dateStr,
          day_number: day,
          day_of_week: dayOfWeek,
          day_name: dayName,
          status: 'NORMAL',
          is_open: true,
          open_time: '09:00',
          close_time: '18:00',
          required_staffing: bp.min_staffing,
          label: 'Normal Operating Day',
          reason: null,
          badge_color: 'slate'
        };

        const override = overrideMap[dateStr];
        const holiday = holidayMap[dateStr];
        const weekly = scheduleMap[dayOfWeek] || { is_open: dayOfWeek !== 0, open_time: '09:00', close_time: '18:00', required_staffing: bp.min_staffing };

        // 1. DATE OVERRIDES (HIGHEST PRIORITY)
        if (override) {
          overridesCount++;
          const isOpen = Boolean(override.is_open);
          resolved.status = 'SPECIAL_OVERRIDE';
          resolved.is_open = isOpen;
          resolved.open_time = isOpen ? override.open_time : '00:00';
          resolved.close_time = isOpen ? override.close_time : '00:00';
          resolved.required_staffing = isOpen ? override.required_staffing : 0;
          resolved.label = `Override: ${override.override_type.replace(/_/g, ' ')}`;
          resolved.reason = override.reason;
          resolved.badge_color = isOpen ? 'crimson' : 'amber';
          resolved.override_details = override;
        }
        // 2. PUBLIC HOLIDAY (SECOND PRIORITY)
        else if (holiday) {
          holidaysCount++;
          const isClosed = Boolean(holiday.is_closed);
          resolved.status = isClosed ? 'HOLIDAY_CLOSED' : 'HOLIDAY_OPEN';
          resolved.is_open = !isClosed;
          resolved.open_time = !isClosed ? holiday.open_time : '00:00';
          resolved.close_time = !isClosed ? holiday.close_time : '00:00';
          resolved.required_staffing = !isClosed ? holiday.required_staffing : 0;
          resolved.label = `Holiday: ${holiday.name}`;
          resolved.reason = holiday.description;
          resolved.badge_color = isClosed ? 'rose' : 'emerald';
          resolved.holiday_details = holiday;
        }
        // 3. WEEKLY SCHEDULE (FALLBACK)
        else {
          if (!weekly.is_open) {
            weeklyOffCount++;
            resolved.status = 'WEEKLY_OFF';
            resolved.is_open = false;
            resolved.open_time = '00:00';
            resolved.close_time = '00:00';
            resolved.required_staffing = 0;
            resolved.label = 'Weekly Off';
            resolved.badge_color = 'zinc';
          } else {
            resolved.status = 'NORMAL';
            resolved.is_open = true;
            resolved.open_time = weekly.open_time;
            resolved.close_time = weekly.close_time;
            resolved.required_staffing = weekly.required_staffing;
            resolved.label = 'Operating Day';
            resolved.badge_color = 'slate';
          }
        }

        if (resolved.is_open) {
          operatingDaysCount++;
          totalRequiredStaffingSlots += resolved.required_staffing;
        } else {
          closedDaysCount++;
        }

        days.push(resolved);
      }

      return res.json({
        success: true,
        month: targetMonth,
        brandProcess: {
          id: bp.id,
          brand_name: bp.brand_name,
          brand_code: bp.brand_code,
          process_name: bp.process_name,
          process_code: bp.process_code,
          min_staffing: bp.min_staffing,
          target_staffing: bp.target_staffing,
          max_staffing: bp.max_staffing,
          continuous_coverage: Boolean(bp.continuous_coverage)
        },
        summary: {
          total_days: daysInMonth,
          operating_days: operatingDaysCount,
          closed_days: closedDaysCount,
          weekly_offs: weeklyOffCount,
          holidays_count: holidaysCount,
          special_overrides_count: overridesCount,
          total_required_staffing_slots: totalRequiredStaffingSlots
        },
        days
      });
    } catch (error) {
      console.error('[calendarController.getCalendarPreview Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to generate calendar preview.' });
    }
  },

  /**
   * Add Public Holiday
   * Admin only
   */
  addHoliday: (req, res) => {
    try {
      const bp = resolveBrandProcess(req.params.processId, req.query.brandId);
      const {
        name,
        holiday_date,
        is_closed = 1,
        open_time = '00:00',
        close_time = '00:00',
        required_staffing = 0,
        description = '',
        scope = 'PROCESS' // 'PROCESS', 'BRAND', or 'GLOBAL'
      } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({ success: false, message: 'Holiday name is required.' });
      }

      if (!holiday_date || !/^\d{4}-\d{2}-\d{2}$/.test(holiday_date)) {
        return res.status(400).json({ success: false, message: "Valid holiday_date ('YYYY-MM-DD') is required." });
      }

      const isClosedVal = is_closed ? 1 : 0;
      const brandIdVal = scope === 'GLOBAL' ? null : (bp ? bp.brand_id : null);
      const bpIdVal = scope === 'PROCESS' ? (bp ? bp.id : null) : null;

      const result = query.run(`
        INSERT INTO calendar_holidays (
          brand_id, brand_process_id, name, holiday_date, is_closed, open_time, close_time, required_staffing, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        brandIdVal,
        bpIdVal,
        name.trim(),
        holiday_date,
        isClosedVal,
        isClosedVal ? '00:00' : open_time,
        isClosedVal ? '00:00' : close_time,
        isClosedVal ? 0 : (parseInt(required_staffing, 10) || 0),
        description ? description.trim() : ''
      ]);

      const created = query.get('SELECT * FROM calendar_holidays WHERE id = ?', [result.lastInsertRowid]);

      logAuditEvent(req.user.id, 'ADD_CALENDAR_HOLIDAY', `Added holiday '${name.trim()}' on ${holiday_date}`);

      return res.status(201).json({
        success: true,
        message: `Public holiday '${name}' added successfully.`,
        holiday: {
          ...created,
          is_closed: Boolean(created.is_closed)
        }
      });
    } catch (error) {
      console.error('[calendarController.addHoliday Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to add public holiday.' });
    }
  },

  /**
   * Update Public Holiday
   * Admin only
   */
  updateHoliday: (req, res) => {
    try {
      const holidayId = parseInt(req.params.holidayId, 10);
      if (!holidayId) {
        return res.status(400).json({ success: false, message: 'Invalid holiday ID specified.' });
      }

      const existing = query.get('SELECT * FROM calendar_holidays WHERE id = ?', [holidayId]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Holiday record not found.' });
      }

      const {
        name,
        holiday_date,
        is_closed,
        open_time,
        close_time,
        required_staffing,
        description
      } = req.body;

      const finalName = name !== undefined ? name.trim() : existing.name;
      const finalDate = holiday_date !== undefined ? holiday_date : existing.holiday_date;
      const finalClosed = is_closed !== undefined ? (is_closed ? 1 : 0) : existing.is_closed;
      const finalOpen = finalClosed ? '00:00' : (open_time !== undefined ? open_time : existing.open_time);
      const finalClose = finalClosed ? '00:00' : (close_time !== undefined ? close_time : existing.close_time);
      const finalStaff = finalClosed ? 0 : (required_staffing !== undefined ? parseInt(required_staffing, 10) : existing.required_staffing);
      const finalDesc = description !== undefined ? description.trim() : existing.description;

      query.run(`
        UPDATE calendar_holidays
        SET name = ?, holiday_date = ?, is_closed = ?, open_time = ?, close_time = ?, required_staffing = ?, description = ?
        WHERE id = ?
      `, [finalName, finalDate, finalClosed, finalOpen, finalClose, finalStaff, finalDesc, holidayId]);

      logAuditEvent(req.user.id, 'UPDATE_CALENDAR_HOLIDAY', `Updated holiday #${holidayId} ('${finalName}')`);

      return res.json({
        success: true,
        message: `Holiday '${finalName}' updated successfully.`
      });
    } catch (error) {
      console.error('[calendarController.updateHoliday Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update holiday.' });
    }
  },

  /**
   * Delete Public Holiday
   * Admin only
   */
  deleteHoliday: (req, res) => {
    try {
      const holidayId = parseInt(req.params.holidayId, 10);
      if (!holidayId) {
        return res.status(400).json({ success: false, message: 'Invalid holiday ID specified.' });
      }

      const existing = query.get('SELECT * FROM calendar_holidays WHERE id = ?', [holidayId]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Holiday record not found.' });
      }

      query.run('DELETE FROM calendar_holidays WHERE id = ?', [holidayId]);

      logAuditEvent(req.user.id, 'DELETE_CALENDAR_HOLIDAY', `Deleted holiday '${existing.name}' on ${existing.holiday_date}`);

      return res.json({
        success: true,
        message: `Holiday '${existing.name}' removed.`
      });
    } catch (error) {
      console.error('[calendarController.deleteHoliday Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to remove holiday.' });
    }
  },

  /**
   * Add Special Date Override
   * Admin only
   */
  addOverride: (req, res) => {
    try {
      const bp = resolveBrandProcess(req.params.processId, req.query.brandId);
      if (!bp) {
        return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });
      }

      const {
        override_date,
        override_type = 'WORKING_SUNDAY',
        is_open = 1,
        open_time = '09:00',
        close_time = '18:00',
        required_staffing = 1,
        reason = ''
      } = req.body;

      if (!override_date || !/^\d{4}-\d{2}-\d{2}$/.test(override_date)) {
        return res.status(400).json({ success: false, message: "Valid override_date ('YYYY-MM-DD') is required." });
      }

      const isOpenVal = is_open ? 1 : 0;

      // Upsert override for this brand_process on this exact date
      const existing = query.get(`
        SELECT id FROM calendar_date_overrides 
        WHERE brand_process_id = ? AND override_date = ?
      `, [bp.id, override_date]);

      let overrideId;
      if (existing) {
        query.run(`
          UPDATE calendar_date_overrides
          SET override_type = ?, is_open = ?, open_time = ?, close_time = ?, required_staffing = ?, reason = ?
          WHERE id = ?
        `, [
          override_type,
          isOpenVal,
          isOpenVal ? open_time : '00:00',
          isOpenVal ? close_time : '00:00',
          isOpenVal ? (parseInt(required_staffing, 10) || 1) : 0,
          reason ? reason.trim() : '',
          existing.id
        ]);
        overrideId = existing.id;
      } else {
        const result = query.run(`
          INSERT INTO calendar_date_overrides (
            brand_process_id, override_date, override_type, is_open, open_time, close_time, required_staffing, reason
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          bp.id,
          override_date,
          override_type,
          isOpenVal,
          isOpenVal ? open_time : '00:00',
          isOpenVal ? close_time : '00:00',
          isOpenVal ? (parseInt(required_staffing, 10) || 1) : 0,
          reason ? reason.trim() : ''
        ]);
        overrideId = result.lastInsertRowid;
      }

      logAuditEvent(
        req.user.id,
        'ADD_CALENDAR_OVERRIDE',
        `Added override (${override_type}) for ${bp.brand_code}-${bp.process_code} on ${override_date}`
      );

      const created = query.get('SELECT * FROM calendar_date_overrides WHERE id = ?', [overrideId]);

      return res.status(201).json({
        success: true,
        message: `Date override for ${override_date} saved successfully.`,
        override: {
          ...created,
          is_open: Boolean(created.is_open)
        }
      });
    } catch (error) {
      console.error('[calendarController.addOverride Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to add date override.' });
    }
  },

  /**
   * Update Date Override
   * Admin only
   */
  updateOverride: (req, res) => {
    try {
      const overrideId = parseInt(req.params.overrideId, 10);
      if (!overrideId) {
        return res.status(400).json({ success: false, message: 'Invalid override ID specified.' });
      }

      const existing = query.get('SELECT * FROM calendar_date_overrides WHERE id = ?', [overrideId]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Override record not found.' });
      }

      const {
        override_type,
        is_open,
        open_time,
        close_time,
        required_staffing,
        reason
      } = req.body;

      const finalType = override_type !== undefined ? override_type : existing.override_type;
      const finalIsOpen = is_open !== undefined ? (is_open ? 1 : 0) : existing.is_open;
      const finalOpen = finalIsOpen ? (open_time || existing.open_time) : '00:00';
      const finalClose = finalIsOpen ? (close_time || existing.close_time) : '00:00';
      const finalStaff = finalIsOpen ? (parseInt(required_staffing, 10) || 1) : 0;
      const finalReason = reason !== undefined ? reason.trim() : existing.reason;

      query.run(`
        UPDATE calendar_date_overrides
        SET override_type = ?, is_open = ?, open_time = ?, close_time = ?, required_staffing = ?, reason = ?
        WHERE id = ?
      `, [finalType, finalIsOpen, finalOpen, finalClose, finalStaff, finalReason, overrideId]);

      logAuditEvent(req.user.id, 'UPDATE_CALENDAR_OVERRIDE', `Updated date override #${overrideId}`);

      return res.json({
        success: true,
        message: 'Date override updated successfully.'
      });
    } catch (error) {
      console.error('[calendarController.updateOverride Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update date override.' });
    }
  },

  /**
   * Delete Date Override
   * Admin only
   */
  deleteOverride: (req, res) => {
    try {
      const overrideId = parseInt(req.params.overrideId, 10);
      if (!overrideId) {
        return res.status(400).json({ success: false, message: 'Invalid override ID specified.' });
      }

      const existing = query.get('SELECT * FROM calendar_date_overrides WHERE id = ?', [overrideId]);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Override record not found.' });
      }

      query.run('DELETE FROM calendar_date_overrides WHERE id = ?', [overrideId]);

      logAuditEvent(req.user.id, 'DELETE_CALENDAR_OVERRIDE', `Deleted override on ${existing.override_date}`);

      return res.json({
        success: true,
        message: 'Date override removed successfully.'
      });
    } catch (error) {
      console.error('[calendarController.deleteOverride Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to remove date override.' });
    }
  },

  /**
   * Get All Public / Gazetted Holidays (Optionally filtered by month)
   */
  getAllHolidays: (req, res) => {
    try {
      const { month } = req.query; // e.g. '2026-11'
      let holidays;
      if (month) {
        holidays = query.all(`
          SELECT id, name, holiday_date, is_closed, description
          FROM calendar_holidays
          WHERE holiday_date LIKE ?
          ORDER BY holiday_date ASC
        `, [`${month}%`]);
      } else {
        holidays = query.all(`
          SELECT id, name, holiday_date, is_closed, description
          FROM calendar_holidays
          ORDER BY holiday_date ASC
        `);
      }
      return res.json({ success: true, holidays });
    } catch (error) {
      console.error('[calendarController.getAllHolidays Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve holidays' });
    }
  }
};

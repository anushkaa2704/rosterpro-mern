import mongoose from 'mongoose';
import {
  BrandProcess,
  OperatingSchedule,
  CalendarHoliday,
  CalendarDateOverride,
  DAY_NAMES
} from '../models/index.js';
import { operatingDateService } from '../services/roster/operatingDateService.js';
import { logAuditEvent } from '../middleware/rbac.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

async function resolveBrandProcess(processIdParam, brandIdQuery) {
  if (isValidId(processIdParam)) {
    const byBp = await BrandProcess.findById(processIdParam)
      .populate('brandId', 'name code')
      .populate('processId', 'name code')
      .lean();
    if (byBp) return byBp;

    const filter = { processId: processIdParam };
    if (isValidId(brandIdQuery)) filter.brandId = brandIdQuery;
    const byProc = await BrandProcess.findOne(filter)
      .populate('brandId', 'name code')
      .populate('processId', 'name code')
      .lean();
    if (byProc) return byProc;
  }
  return null;
}

function serializeSchedule(s) {
  return {
    id: s._id.toString(),
    brand_process_id: s.brandProcessId.toString(),
    day_of_week: s.dayOfWeek,
    day_name: s.dayName,
    is_open: Boolean(s.isOpen),
    open_time: s.openTime,
    close_time: s.closeTime,
    required_staffing: s.requiredStaffing
  };
}

function serializeHoliday(h) {
  return {
    id: h._id.toString(),
    brand_process_id: h.brandProcessId ? h.brandProcessId.toString() : null,
    brand_id: h.brandId ? h.brandId.toString() : null,
    name: h.name,
    holiday_date: h.holidayDate,
    is_closed: Boolean(h.isClosed),
    open_time: h.openTime,
    close_time: h.closeTime,
    required_staffing: h.requiredStaffing,
    description: h.description || '',
    created_at: h.createdAt
  };
}

function serializeOverride(o) {
  return {
    id: o._id.toString(),
    brand_process_id: o.brandProcessId.toString(),
    override_date: o.overrideDate,
    override_type: o.overrideType,
    is_open: Boolean(o.isOpen),
    open_time: o.openTime,
    close_time: o.closeTime,
    required_staffing: o.requiredStaffing,
    reason: o.reason,
    created_at: o.createdAt
  };
}

export const calendarController = {
  getCalendar: async (req, res) => {
    try {
      const bp = await resolveBrandProcess(req.params.processId, req.query.brandId);
      if (!bp) return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });

      const [schedules, holidays, overrides] = await Promise.all([
        OperatingSchedule.find({ brandProcessId: bp._id }).sort({ dayOfWeek: 1 }).lean(),
        CalendarHoliday.find({ $or: [{ brandProcessId: bp._id }, { brandProcessId: null }] }).sort({ holidayDate: 1 }).lean(),
        CalendarDateOverride.find({ brandProcessId: bp._id }).sort({ overrideDate: 1 }).lean()
      ]);

      return res.json({
        success: true,
        brandProcess: {
          id: bp._id.toString(),
          brand_id: bp.brandId?._id?.toString(),
          brand_name: bp.brandId?.name,
          process_id: bp.processId?._id?.toString(),
          process_name: bp.processId?.name,
          min_staffing: bp.minStaffing,
          target_staffing: bp.targetStaffing,
          calendar_type: bp.calendarType
        },
        weeklySchedule: schedules.map(serializeSchedule),
        holidays: holidays.map(serializeHoliday),
        overrides: overrides.map(serializeOverride)
      });
    } catch (error) {
      console.error('[calendarController.getCalendar Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve operating calendar.' });
    }
  },

  updateWeeklySchedule: async (req, res) => {
    try {
      const bp = await resolveBrandProcess(req.params.processId, req.query.brandId);
      if (!bp) return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });

      const days = req.body.weeklySchedule || req.body.schedule || req.body.days || [];
      if (!Array.isArray(days) || days.length === 0) {
        return res.status(400).json({ success: false, message: 'Schedule days array is required.' });
      }

      for (const d of days) {
        const dow = parseInt(d.day_of_week ?? d.dayOfWeek, 10);
        if (isNaN(dow) || dow < 0 || dow > 6) continue;
        const isOpen = Boolean(d.is_open ?? d.isOpen);
        await OperatingSchedule.findOneAndUpdate(
          { brandProcessId: bp._id, dayOfWeek: dow },
          {
            $set: {
              dayName: DAY_NAMES[dow],
              isOpen,
              openTime: isOpen ? (d.open_time ?? d.openTime ?? '09:00') : '00:00',
              closeTime: isOpen ? (d.close_time ?? d.closeTime ?? '18:00') : '00:00',
              requiredStaffing: isOpen ? (parseInt(d.required_staffing ?? d.requiredStaffing ?? bp.minStaffing, 10) || 1) : 0
            }
          },
          { upsert: true, returnDocument: 'after' }
        );
      }

      await logAuditEvent(req.user.id, 'UPDATE_CALENDAR', 'OPERATING_SCHEDULE', bp._id.toString(), `Updated weekly schedule for brand process ${bp._id}`);
      const updated = await OperatingSchedule.find({ brandProcessId: bp._id }).sort({ dayOfWeek: 1 }).lean();
      return res.json({ success: true, message: 'Weekly operating schedule updated.', weeklySchedule: updated.map(serializeSchedule) });
    } catch (error) {
      console.error('[calendarController.updateWeeklySchedule Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update weekly schedule.' });
    }
  },

  getCalendarPreview: async (req, res) => {
    try {
      const bp = await resolveBrandProcess(req.params.processId, req.query.brandId);
      if (!bp) return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });

      const month = req.query.month || new Date().toISOString().slice(0, 7);
      const [yearStr, monthStr] = month.split('-');
      const year = parseInt(yearStr, 10);
      const monthNumber = parseInt(monthStr, 10);
      const daysInMonth = new Date(year, monthNumber, 0).getDate();
      const startDate = `${month}-01`;
      const endDate = `${month}-${String(daysInMonth).padStart(2, '0')}`;

      const calData = await operatingDateService.fetchCalendarData({
        brandProcessIds: [bp._id.toString()],
        startDate,
        endDate
      });

      const days = operatingDateService.calculateOperatingRequirements({
        brandProcesses: [
          {
            id: bp._id.toString(),
            brand_id: bp.brandId?._id?.toString(),
            brand_name: bp.brandId?.name,
            brand_code: bp.brandId?.code,
            process_id: bp.processId?._id?.toString(),
            process_name: bp.processId?.name,
            process_code: bp.processId?.code,
            min_staffing: bp.minStaffing,
            target_staffing: bp.targetStaffing,
            continuous_coverage: bp.continuousCoverage ? 1 : 0,
            calendar_type: bp.calendarType
          }
        ],
        period: { month, year, monthNumber, startDate, endDate, daysInMonth },
        ...calData
      });

      return res.json({ success: true, month, days });
    } catch (error) {
      console.error('[calendarController.getCalendarPreview Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to generate calendar preview.' });
    }
  },

  addHoliday: async (req, res) => {
    try {
      const bp = await resolveBrandProcess(req.params.processId, req.query.brandId);
      const { name, holiday_date, is_closed = true, open_time = null, close_time = null, required_staffing = 0, description = '' } = req.body;
      if (!name || !holiday_date) return res.status(400).json({ success: false, message: 'name and holiday_date are required.' });

      const created = await CalendarHoliday.create({
        brandProcessId: bp?._id || null,
        brandId: bp?.brandId?._id || null,
        name: name.trim(),
        holidayDate: holiday_date.slice(0, 10),
        isClosed: Boolean(is_closed),
        openTime: open_time,
        closeTime: close_time,
        requiredStaffing: parseInt(required_staffing, 10) || 0,
        description
      });

      await logAuditEvent(req.user.id, 'CREATE_HOLIDAY', 'CALENDAR_HOLIDAY', created._id.toString(), `Added holiday '${name}' on ${holiday_date}`);
      return res.status(201).json({ success: true, message: 'Holiday added successfully.', holiday: serializeHoliday(created.toObject()) });
    } catch (error) {
      console.error('[calendarController.addHoliday Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to add holiday.' });
    }
  },

  updateHoliday: async (req, res) => {
    try {
      const { holidayId } = req.params;
      if (!isValidId(holidayId)) return res.status(400).json({ success: false, message: 'Invalid holiday ID.' });
      const doc = await CalendarHoliday.findById(holidayId);
      if (!doc) return res.status(404).json({ success: false, message: 'Holiday not found.' });

      const { name, holiday_date, is_closed, open_time, close_time, required_staffing, description } = req.body;
      if (name !== undefined) doc.name = name.trim();
      if (holiday_date !== undefined) doc.holidayDate = holiday_date.slice(0, 10);
      if (is_closed !== undefined) doc.isClosed = Boolean(is_closed);
      if (open_time !== undefined) doc.openTime = open_time;
      if (close_time !== undefined) doc.closeTime = close_time;
      if (required_staffing !== undefined) doc.requiredStaffing = parseInt(required_staffing, 10) || 0;
      if (description !== undefined) doc.description = description;
      await doc.save();

      await logAuditEvent(req.user.id, 'UPDATE_HOLIDAY', 'CALENDAR_HOLIDAY', holidayId, `Updated holiday #${holidayId}`);
      return res.json({ success: true, message: 'Holiday updated successfully.', holiday: serializeHoliday(doc.toObject()) });
    } catch (error) {
      console.error('[calendarController.updateHoliday Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update holiday.' });
    }
  },

  deleteHoliday: async (req, res) => {
    try {
      const { holidayId } = req.params;
      if (!isValidId(holidayId)) return res.status(400).json({ success: false, message: 'Invalid holiday ID.' });
      const deleted = await CalendarHoliday.findByIdAndDelete(holidayId);
      if (!deleted) return res.status(404).json({ success: false, message: 'Holiday not found.' });

      await logAuditEvent(req.user.id, 'DELETE_HOLIDAY', 'CALENDAR_HOLIDAY', holidayId, `Deleted holiday #${holidayId}`);
      return res.json({ success: true, message: 'Holiday deleted successfully.' });
    } catch (error) {
      console.error('[calendarController.deleteHoliday Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to delete holiday.' });
    }
  },

  addOverride: async (req, res) => {
    try {
      const bp = await resolveBrandProcess(req.params.processId, req.query.brandId);
      if (!bp) return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });

      const { override_date, override_type = 'SPECIAL_EVENT', is_open = true, open_time = null, close_time = null, required_staffing = null, reason } = req.body;
      if (!override_date || !reason) return res.status(400).json({ success: false, message: 'override_date and reason are required.' });

      const doc = await CalendarDateOverride.findOneAndUpdate(
        { brandProcessId: bp._id, overrideDate: override_date.slice(0, 10) },
        {
          $set: {
            overrideType: override_type,
            isOpen: Boolean(is_open),
            openTime: open_time,
            closeTime: close_time,
            requiredStaffing: required_staffing !== null && required_staffing !== '' ? parseInt(required_staffing, 10) : null,
            reason: reason.trim()
          }
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      );

      await logAuditEvent(req.user.id, 'CREATE_OVERRIDE', 'CALENDAR_OVERRIDE', doc._id.toString(), `Added date override on ${override_date}`);
      return res.status(201).json({ success: true, message: 'Date override saved.', override: serializeOverride(doc.toObject()) });
    } catch (error) {
      console.error('[calendarController.addOverride Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to add date override.' });
    }
  },

  updateOverride: async (req, res) => {
    try {
      const { overrideId } = req.params;
      if (!isValidId(overrideId)) return res.status(400).json({ success: false, message: 'Invalid override ID.' });
      const doc = await CalendarDateOverride.findById(overrideId);
      if (!doc) return res.status(404).json({ success: false, message: 'Date override not found.' });

      const { override_date, override_type, is_open, open_time, close_time, required_staffing, reason } = req.body;
      if (override_date !== undefined) doc.overrideDate = override_date.slice(0, 10);
      if (override_type !== undefined) doc.overrideType = override_type;
      if (is_open !== undefined) doc.isOpen = Boolean(is_open);
      if (open_time !== undefined) doc.openTime = open_time;
      if (close_time !== undefined) doc.closeTime = close_time;
      if (required_staffing !== undefined) doc.requiredStaffing = required_staffing !== null ? parseInt(required_staffing, 10) : null;
      if (reason !== undefined) doc.reason = reason.trim();
      await doc.save();

      await logAuditEvent(req.user.id, 'UPDATE_OVERRIDE', 'CALENDAR_OVERRIDE', overrideId, `Updated date override #${overrideId}`);
      return res.json({ success: true, message: 'Date override updated.', override: serializeOverride(doc.toObject()) });
    } catch (error) {
      console.error('[calendarController.updateOverride Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update date override.' });
    }
  },

  deleteOverride: async (req, res) => {
    try {
      const { overrideId } = req.params;
      if (!isValidId(overrideId)) return res.status(400).json({ success: false, message: 'Invalid override ID.' });
      const deleted = await CalendarDateOverride.findByIdAndDelete(overrideId);
      if (!deleted) return res.status(404).json({ success: false, message: 'Date override not found.' });

      await logAuditEvent(req.user.id, 'DELETE_OVERRIDE', 'CALENDAR_OVERRIDE', overrideId, `Deleted date override #${overrideId}`);
      return res.json({ success: true, message: 'Date override deleted.' });
    } catch (error) {
      console.error('[calendarController.deleteOverride Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to delete date override.' });
    }
  },

  getAllHolidays: async (req, res) => {
    try {
      const { month } = req.query;
      const filter = month ? { holidayDate: { $regex: `^${month}-` } } : {};
      const docs = await CalendarHoliday.find(filter).sort({ holidayDate: 1 }).lean();
      return res.json({ success: true, holidays: docs.map(serializeHoliday) });
    } catch (error) {
      console.error('[calendarController.getAllHolidays Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve holidays.' });
    }
  }
};

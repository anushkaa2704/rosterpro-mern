import mongoose from 'mongoose';
import {
  Brand,
  Process,
  BrandProcess,
  OperatingSchedule,
  EmployeeAssignment,
  DAY_NAMES
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

export const processController = {
  getProcesses: async (req, res) => {
    try {
      const [docs, counts] = await Promise.all([
        Process.find({}).sort({ name: 1 }).lean(),
        BrandProcess.aggregate([
          { $match: { status: 'ACTIVE' } },
          { $group: { _id: '$processId', count: { $sum: 1 } } }
        ])
      ]);
      const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));
      const processes = docs.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        code: p.code,
        description: p.description || '',
        priority: p.priority,
        status: p.status,
        created_at: p.createdAt,
        brand_count: countMap.get(p._id.toString()) || 0
      }));
      return res.json({ success: true, processes });
    } catch (error) {
      console.error('[processController.getProcesses Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve processes catalog.' });
    }
  },

  createCatalogProcess: async (req, res) => {
    try {
      const { name, code, description = '' } = req.body;
      if (!name?.trim()) return res.status(400).json({ success: false, message: 'Process name is required.' });
      if (!code?.trim()) return res.status(400).json({ success: false, message: 'Process code is required.' });

      const cleanCode = code.trim().toUpperCase();
      const existing = await Process.findOne({ code: cleanCode }).select('name').lean();
      if (existing) {
        return res.status(400).json({
          success: false,
          message: `Process code '${cleanCode}' already exists in the catalog ('${existing.name}').`
        });
      }

      const created = await Process.create({
        name: name.trim(),
        code: cleanCode,
        description: description.trim(),
        status: 'ACTIVE'
      });

      await logAuditEvent(req.user.id, 'CREATE_PROCESS', 'PROCESS', created._id.toString(), `Added '${created.name}' (${cleanCode}) to process catalog`);

      return res.status(201).json({
        success: true,
        message: `Process '${created.name}' added to catalog.`,
        process: {
          id: created._id.toString(),
          name: created.name,
          code: created.code,
          description: created.description,
          status: created.status,
          created_at: created.createdAt
        }
      });
    } catch (error) {
      console.error('[processController.createCatalogProcess Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create process.' });
    }
  },

  getBrandProcesses: async (req, res) => {
    try {
      const { brandId } = req.params;
      if (!isValidId(brandId)) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      const brandDoc = await Brand.findById(brandId).select('name code status').lean();
      if (!brandDoc) return res.status(404).json({ success: false, message: 'Brand not found.' });

      if (req.user.role === 'EMPLOYEE') {
        const assigned = await EmployeeAssignment.exists({
          userId: req.user.id,
          brandId,
          status: 'ACTIVE'
        });
        if (!assigned) {
          return res.status(403).json({
            success: false,
            message: 'You do not have access to view processes for this brand.'
          });
        }
      }

      const bpDocs = await BrandProcess.find({ brandId }).populate('processId').lean();
      const bpIds = bpDocs.map((bp) => bp._id);

      const [openDaysAgg, staffDocs] = await Promise.all([
        bpIds.length
          ? OperatingSchedule.aggregate([
              { $match: { brandProcessId: { $in: bpIds }, isOpen: true } },
              { $group: { _id: '$brandProcessId', count: { $sum: 1 } } }
            ])
          : [],
        EmployeeAssignment.find({ brandId, status: 'ACTIVE' }).select('processId userId').lean()
      ]);

      const openDaysMap = new Map(openDaysAgg.map((r) => [r._id.toString(), r.count]));
      const staffByProc = new Map();
      for (const s of staffDocs) {
        const pKey = s.processId.toString();
        const set = staffByProc.get(pKey) || new Set();
        set.add(s.userId.toString());
        staffByProc.set(pKey, set);
      }

      const processes = bpDocs
        .filter((bp) => bp.processId)
        .map((bp) => ({
          brand_process_id: bp._id.toString(),
          id: bp._id.toString(),
          brand_id: brandId,
          brand_name: brandDoc.name,
          brand_code: brandDoc.code,
          process_id: bp.processId._id.toString(),
          process_name: bp.processId.name,
          process_code: bp.processId.code,
          process_description: bp.processId.description || '',
          status: bp.status,
          operating_hours: bp.operatingHours,
          min_staffing: bp.minStaffing,
          target_staffing: bp.targetStaffing,
          max_staffing: bp.maxStaffing,
          continuous_coverage: bp.continuousCoverage,
          calendar_type: bp.calendarType,
          notes: bp.notes || '',
          created_at: bp.createdAt,
          updated_at: bp.updatedAt,
          open_days_count: openDaysMap.get(bp._id.toString()) || 0,
          assigned_employee_count: staffByProc.get(bp.processId._id.toString())?.size || 0
        }))
        .sort((a, b) => a.process_name.localeCompare(b.process_name));

      return res.json({
        success: true,
        brand: { id: brandDoc._id.toString(), name: brandDoc.name, code: brandDoc.code, status: brandDoc.status },
        processes
      });
    } catch (error) {
      console.error('[processController.getBrandProcesses Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve brand processes.' });
    }
  },

  addProcessToBrand: async (req, res) => {
    try {
      const { brandId } = req.params;
      if (!isValidId(brandId)) return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });

      const brand = await Brand.findById(brandId).lean();
      if (!brand) return res.status(404).json({ success: false, message: 'Brand not found.' });
      if (brand.status !== 'ACTIVE') {
        return res.status(400).json({
          success: false,
          message: `Brand '${brand.name}' is currently INACTIVE. Reactivate it first to configure processes.`
        });
      }

      const {
        processId,
        name,
        code,
        description = '',
        min_staffing = 1,
        target_staffing = 2,
        max_staffing = null,
        continuous_coverage = false,
        operating_hours = '09:00 - 18:00',
        calendar_type = 'CUSTOM',
        notes = ''
      } = req.body;

      let targetProcess = null;
      if (isValidId(processId)) {
        targetProcess = await Process.findById(processId).lean();
      } else if (name?.trim() && code?.trim()) {
        const cleanCode = code.trim().toUpperCase();
        targetProcess = await Process.findOneAndUpdate(
          { code: cleanCode },
          { $setOnInsert: { name: name.trim(), code: cleanCode, description: description.trim(), status: 'ACTIVE' } },
          { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        ).lean();
      } else {
        return res.status(400).json({
          success: false,
          message: 'Please select an existing process from catalog or specify a name and unique code.'
        });
      }

      if (!targetProcess) return res.status(404).json({ success: false, message: 'Specified process was not found.' });

      const duplicate = await BrandProcess.exists({ brandId, processId: targetProcess._id });
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Process '${targetProcess.name}' (${targetProcess.code}) is already configured under brand '${brand.name}'.`
        });
      }

      const minStaff = parseInt(min_staffing, 10);
      const targetStaff = parseInt(target_staffing, 10);
      const maxStaff = max_staffing !== null && max_staffing !== undefined && max_staffing !== '' ? parseInt(max_staffing, 10) : null;
      const validCal = ['365_DAYS', 'MON_TO_SAT', 'MON_TO_FRI', 'CUSTOM'].includes(calendar_type)
        ? calendar_type
        : 'CUSTOM';

      const bp = await BrandProcess.create({
        brandId,
        processId: targetProcess._id,
        status: 'ACTIVE',
        operatingHours: operating_hours,
        minStaffing: isNaN(minStaff) ? 1 : minStaff,
        targetStaffing: isNaN(targetStaff) ? 2 : targetStaff,
        maxStaffing: maxStaff,
        continuousCoverage: Boolean(continuous_coverage),
        calendarType: validCal,
        notes: notes ? notes.trim() : ''
      });

      const schedDocs = DAY_NAMES.map((dayName, day) => ({
        brandProcessId: bp._id,
        dayOfWeek: day,
        dayName,
        isOpen: day !== 0,
        openTime: day !== 0 ? '09:00' : '00:00',
        closeTime: day !== 0 ? '18:00' : '00:00',
        requiredStaffing: day !== 0 ? bp.minStaffing : 0
      }));
      await OperatingSchedule.insertMany(schedDocs);

      await logAuditEvent(req.user.id, 'CREATE_PROCESS', 'BRAND_PROCESS', bp._id.toString(), `Configured process '${targetProcess.name}' under brand '${brand.name}'`);

      return res.status(201).json({
        success: true,
        message: `Process '${targetProcess.name}' successfully configured for brand '${brand.name}'.`,
        brandProcess: {
          id: bp._id.toString(),
          brand_id: brandId,
          brand_name: brand.name,
          brand_code: brand.code,
          process_id: targetProcess._id.toString(),
          process_name: targetProcess.name,
          process_code: targetProcess.code,
          status: bp.status,
          min_staffing: bp.minStaffing,
          target_staffing: bp.targetStaffing,
          max_staffing: bp.maxStaffing,
          continuous_coverage: bp.continuousCoverage,
          operating_hours: bp.operatingHours,
          calendar_type: bp.calendarType,
          notes: bp.notes
        }
      });
    } catch (error) {
      console.error('[processController.addProcessToBrand Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to configure process for brand.' });
    }
  },

  updateBrandProcess: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID specified.' });

      const bp = await BrandProcess.findById(id);
      if (!bp) return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });

      const { min_staffing, target_staffing, max_staffing, continuous_coverage, operating_hours, calendar_type, notes, status } = req.body;
      if (min_staffing !== undefined) bp.minStaffing = parseInt(min_staffing, 10);
      if (target_staffing !== undefined) bp.targetStaffing = parseInt(target_staffing, 10);
      if (max_staffing !== undefined) bp.maxStaffing = max_staffing !== null && max_staffing !== '' ? parseInt(max_staffing, 10) : null;
      if (continuous_coverage !== undefined) bp.continuousCoverage = Boolean(continuous_coverage);
      if (operating_hours !== undefined) bp.operatingHours = operating_hours.trim();
      if (calendar_type !== undefined && ['365_DAYS', 'MON_TO_SAT', 'MON_TO_FRI', 'CUSTOM'].includes(calendar_type)) {
        bp.calendarType = calendar_type;
      }
      if (notes !== undefined) bp.notes = notes.trim();
      if (status !== undefined && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        bp.status = status.toUpperCase();
      }
      await bp.save();

      await logAuditEvent(req.user.id, 'UPDATE_PROCESS', 'BRAND_PROCESS', id, `Updated configuration for brand process #${id}`);

      const populated = await BrandProcess.findById(id).populate('brandId', 'name code').populate('processId', 'name code').lean();
      return res.json({
        success: true,
        message: 'Brand process configuration updated successfully.',
        brandProcess: {
          id: populated._id.toString(),
          brand_id: populated.brandId?._id?.toString(),
          brand_name: populated.brandId?.name,
          brand_code: populated.brandId?.code,
          process_id: populated.processId?._id?.toString(),
          process_name: populated.processId?.name,
          process_code: populated.processId?.code,
          min_staffing: populated.minStaffing,
          target_staffing: populated.targetStaffing,
          max_staffing: populated.maxStaffing,
          continuous_coverage: populated.continuousCoverage,
          operating_hours: populated.operatingHours,
          calendar_type: populated.calendarType,
          notes: populated.notes,
          status: populated.status
        }
      });
    } catch (error) {
      console.error('[processController.updateBrandProcess Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update brand process.' });
    }
  },

  updateBrandProcessStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid ID specified.' });
      if (!status || !['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        return res.status(400).json({ success: false, message: "Status must be 'ACTIVE' or 'INACTIVE'." });
      }
      const targetStatus = status.toUpperCase();
      const updated = await BrandProcess.findByIdAndUpdate(id, { $set: { status: targetStatus } });
      if (!updated) return res.status(404).json({ success: false, message: 'Brand process configuration not found.' });

      await logAuditEvent(req.user.id, 'UPDATE_PROCESS', 'BRAND_PROCESS', id, `Changed status of brand process #${id} to ${targetStatus}`);
      return res.json({
        success: true,
        message: `Brand process is now marked as ${targetStatus}.`,
        brandProcessId: id,
        status: targetStatus
      });
    } catch (error) {
      console.error('[processController.updateBrandProcessStatus Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update brand process status.' });
    }
  }
};

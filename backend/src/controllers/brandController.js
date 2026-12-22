import mongoose from 'mongoose';
import {
  Brand,
  BRAND_STATUSES,
  OPERATING_CALENDARS,
  ALLOCATION_TYPES,
  Process,
  BrandProcess,
  OperatingSchedule,
  DAY_NAMES,
  EmployeeAssignment,
  PodMembership
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeBrandSummary(brandDoc, processCount = 0, assignedEmployeeCount = 0) {
  return {
    id: brandDoc._id.toString(),
    name: brandDoc.name,
    code: brandDoc.code,
    description: brandDoc.description || '',
    operating_calendar: brandDoc.operatingCalendar,
    allocation_type: brandDoc.allocationType,
    sla_target: brandDoc.slaTarget,
    contact_email: brandDoc.contactEmail || null,
    contact_phone: brandDoc.contactPhone || null,
    status: brandDoc.status,
    created_at: brandDoc.createdAt,
    updated_at: brandDoc.updatedAt,
    process_count: processCount,
    assigned_employee_count: assignedEmployeeCount,
    assigned_staff_count: assignedEmployeeCount
  };
}

export const brandController = {
  /**
   * List Brands with Search, Status Filtering, Sorting, and Pagination
   * Includes process count and assigned employee count
   */
  getBrands: async (req, res) => {
    try {
      const {
        search = '',
        status,
        sortBy = 'name',
        sortOrder = 'ASC',
        page = 1,
        limit = 10
      } = req.query;

      const userRole = req.user.role;
      const userPodId = req.user.podId;
      const userId = req.user.id;

      const filter = {};

      // RBAC Scoping
      if (req.query.assignedOnly === 'true' && userRole === 'EMPLOYEE') {
        const assignedBrandIds = await EmployeeAssignment.distinct('brandId', {
          userId,
          status: 'ACTIVE'
        });
        filter._id = { $in: assignedBrandIds };
      } else if (userRole === 'POD_LEAD' && req.query.podOnly === 'true' && userPodId) {
        const podUserIds = await PodMembership.distinct('userId', { podId: userPodId });
        const podBrandIds = await EmployeeAssignment.distinct('brandId', {
          userId: { $in: podUserIds },
          status: 'ACTIVE'
        });
        filter._id = { $in: podBrandIds };
      }

      if (search && search.trim()) {
        const rx = new RegExp(escapeRegex(search.trim()), 'i');
        filter.$or = [{ name: rx }, { code: rx }, { description: rx }];
      }

      if (status && BRAND_STATUSES.includes(status.toUpperCase())) {
        filter.status = status.toUpperCase();
      }

      const validSortColumns = {
        name: 'name',
        code: 'code',
        created_at: 'createdAt',
        createdAt: 'createdAt',
        status: 'status'
      };
      const sortColumn = validSortColumns[sortBy] || validSortColumns[sortBy.toLowerCase()] || 'name';
      const order = sortOrder.toUpperCase() === 'DESC' ? -1 : 1;

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitVal = Math.max(1, parseInt(limit, 10) || 10);
      const skip = (pageNum - 1) * limitVal;

      const [total, brandDocs] = await Promise.all([
        Brand.countDocuments(filter),
        Brand.find(filter)
          .sort({ [sortColumn]: order })
          .skip(skip)
          .limit(limitVal)
          .lean()
      ]);

      const brandIds = brandDocs.map((b) => b._id);

      const [processCounts, staffCounts] = await Promise.all([
        brandIds.length
          ? BrandProcess.aggregate([
              { $match: { brandId: { $in: brandIds }, status: 'ACTIVE' } },
              { $group: { _id: '$brandId', count: { $sum: 1 } } }
            ])
          : [],
        brandIds.length
          ? EmployeeAssignment.aggregate([
              { $match: { brandId: { $in: brandIds }, status: 'ACTIVE' } },
              { $group: { _id: '$brandId', users: { $addToSet: '$userId' } } },
              { $project: { count: { $size: '$users' } } }
            ])
          : []
      ]);

      const processCountMap = new Map(processCounts.map((r) => [r._id.toString(), r.count]));
      const staffCountMap = new Map(staffCounts.map((r) => [r._id.toString(), r.count]));

      const brands = brandDocs.map((b) => {
        const key = b._id.toString();
        return serializeBrandSummary(
          b,
          processCountMap.get(key) || 0,
          staffCountMap.get(key) || 0
        );
      });

      return res.json({
        success: true,
        brands,
        pagination: {
          total,
          page: pageNum,
          limit: limitVal,
          totalPages: Math.ceil(total / limitVal) || 1
        }
      });
    } catch (error) {
      console.error('[brandController.getBrands Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve brands catalog.' });
    }
  },

  /**
   * Get Single Brand Details by ID
   * Includes configured processes, staffing summaries, and assigned employees
   */
  getBrandById: async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      const brand = await Brand.findById(id).lean();
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }

      if (req.user.role === 'EMPLOYEE') {
        const assigned = await EmployeeAssignment.exists({
          userId: req.user.id,
          brandId: id,
          status: 'ACTIVE'
        });
        if (!assigned) {
          return res.status(403).json({ success: false, message: 'You do not have access to view this brand.' });
        }
      }

      const [brandProcessDocs, assignmentDocs] = await Promise.all([
        BrandProcess.find({ brandId: id }).populate('processId').lean(),
        EmployeeAssignment.find({ brandId: id, status: 'ACTIVE' })
          .populate('userId', 'employeeId name email')
          .populate('processId', 'name code')
          .lean()
      ]);

      const bpIds = brandProcessDocs.map((bp) => bp._id);
      const openDaysAgg = bpIds.length
        ? await OperatingSchedule.aggregate([
            { $match: { brandProcessId: { $in: bpIds }, isOpen: true } },
            { $group: { _id: '$brandProcessId', count: { $sum: 1 } } }
          ])
        : [];
      const openDaysMap = new Map(openDaysAgg.map((r) => [r._id.toString(), r.count]));

      const staffByProcess = new Map();
      for (const ea of assignmentDocs) {
        if (!ea.processId || !ea.userId) continue;
        const pKey = ea.processId._id.toString();
        const set = staffByProcess.get(pKey) || new Set();
        set.add(ea.userId._id.toString());
        staffByProcess.set(pKey, set);
      }

      const processes = brandProcessDocs
        .filter((bp) => bp.processId)
        .map((bp) => {
          const pKey = bp.processId._id.toString();
          return {
            brand_process_id: bp._id.toString(),
            process_id: pKey,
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
            open_days_per_week: openDaysMap.get(bp._id.toString()) || 0,
            assigned_staff_count: staffByProcess.get(pKey)?.size || 0
          };
        })
        .sort((a, b) => a.process_name.localeCompare(b.process_name));

      const assignedEmployees = assignmentDocs
        .filter((ea) => ea.userId && ea.processId)
        .map((ea) => ({
          assignment_id: ea._id.toString(),
          user_id: ea.userId._id.toString(),
          employee_id: ea.userId.employeeId || null,
          name: ea.userId.name,
          email: ea.userId.email,
          process_name: ea.processId.name,
          process_code: ea.processId.code,
          assignment_type: ea.assignmentType,
          is_primary: ea.isPrimary,
          start_date: ea.startDate,
          end_date: ea.endDate,
          assignment_status: ea.status
        }))
        .sort((a, b) => a.name.localeCompare(b.name));

      return res.json({
        success: true,
        brand: {
          id: brand._id.toString(),
          name: brand.name,
          code: brand.code,
          description: brand.description || '',
          operating_calendar: brand.operatingCalendar,
          allocation_type: brand.allocationType,
          sla_target: brand.slaTarget,
          contact_email: brand.contactEmail || null,
          contact_phone: brand.contactPhone || null,
          status: brand.status,
          created_at: brand.createdAt,
          updated_at: brand.updatedAt,
          processes,
          assignedEmployees,
          process_count: processes.length,
          assigned_employee_count: new Set(assignedEmployees.map((e) => e.user_id)).size
        }
      });
    } catch (error) {
      console.error('[brandController.getBrandById Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve brand details.' });
    }
  },

  /**
   * Create New Brand
   * Admin only
   */
  createBrand: async (req, res) => {
    try {
      const {
        name,
        code,
        description = '',
        contact_email = null,
        contact_phone = null,
        operating_calendar = 'CUSTOM_SCHEDULE',
        allocation_type = 'DEDICATED',
        sla_target = 100.0,
        status = 'ACTIVE'
      } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({ success: false, message: 'Brand name is required.' });
      }
      if (!code || !code.trim()) {
        return res.status(400).json({ success: false, message: 'Brand code is required.' });
      }

      const cleanCode = code.trim().toUpperCase();
      const cleanName = name.trim();

      const existingCode = await Brand.findOne({ code: cleanCode }).select('name').lean();
      if (existingCode) {
        return res.status(400).json({
          success: false,
          message: `Brand code '${cleanCode}' is already in use by '${existingCode.name}'. Please choose a unique code.`
        });
      }

      const existingName = await Brand.findOne({
        name: new RegExp(`^${escapeRegex(cleanName)}$`, 'i')
      })
        .select('_id')
        .lean();
      if (existingName) {
        return res.status(400).json({
          success: false,
          message: `Brand name '${cleanName}' is already in use. Please choose a distinct name.`
        });
      }

      if (contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact_email.trim())) {
        return res.status(400).json({ success: false, message: 'Please provide a valid contact email address.' });
      }

      const validCalendar = OPERATING_CALENDARS.includes(operating_calendar)
        ? operating_calendar
        : 'CUSTOM_SCHEDULE';
      const validAllocation = ALLOCATION_TYPES.includes(allocation_type)
        ? allocation_type
        : 'DEDICATED';

      const newBrandDoc = await Brand.create({
        name: cleanName,
        code: cleanCode,
        operatingCalendar: validCalendar,
        allocationType: validAllocation,
        slaTarget: parseFloat(sla_target) || 100.0,
        description: description ? description.trim() : '',
        contactEmail: contact_email ? contact_email.trim() : null,
        contactPhone: contact_phone ? contact_phone.trim() : null,
        status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'
      });

      // Auto-attach all catalog processes & default 7-day operating schedules
      try {
        const catalogProcesses = await Process.find({}).select('_id').lean();
        for (const proc of catalogProcesses) {
          const bp = await BrandProcess.findOneAndUpdate(
            { brandId: newBrandDoc._id, processId: proc._id },
            {
              $setOnInsert: {
                brandId: newBrandDoc._id,
                processId: proc._id,
                status: 'ACTIVE',
                minStaffing: 1,
                targetStaffing: 1
              }
            },
            { upsert: true, returnDocument: 'after' }
          );

          const scheduleOps = DAY_NAMES.map((dayName, dayOfWeek) => ({
            updateOne: {
              filter: { brandProcessId: bp._id, dayOfWeek },
              update: {
                $setOnInsert: {
                  brandProcessId: bp._id,
                  dayOfWeek,
                  dayName,
                  isOpen: true,
                  openTime: '09:00',
                  closeTime: '18:00',
                  requiredStaffing: 1
                }
              },
              upsert: true
            }
          }));
          if (scheduleOps.length) {
            await OperatingSchedule.bulkWrite(scheduleOps);
          }
        }
      } catch (attErr) {
        console.error('[brandController.createBrand auto-attach error]', attErr);
      }

      await logAuditEvent(req.user.id, 'CREATE_BRAND', 'BRANDS', newBrandDoc._id.toString(), `Created brand '${cleanName}' with code '${cleanCode}'`);

      return res.status(201).json({
        success: true,
        message: `Brand '${cleanName}' created successfully.`,
        brand: serializeBrandSummary(newBrandDoc.toObject())
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(400).json({ success: false, message: 'Brand name or code already exists.' });
      }
      console.error('[brandController.createBrand Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create brand.' });
    }
  },

  /**
   * Update Brand Details
   * Admin only
   */
  updateBrand: async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      const brand = await Brand.findById(id);
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }

      const {
        name,
        code,
        description,
        contact_email,
        contact_phone,
        operating_calendar,
        allocation_type,
        sla_target,
        status
      } = req.body;

      const cleanName = name !== undefined ? name.trim() : brand.name;
      if (!cleanName) {
        return res.status(400).json({ success: false, message: 'Brand name cannot be empty.' });
      }

      const cleanCode = code !== undefined ? code.trim().toUpperCase() : brand.code;
      if (!cleanCode) {
        return res.status(400).json({ success: false, message: 'Brand code cannot be empty.' });
      }

      if (cleanCode !== brand.code) {
        const conflict = await Brand.findOne({ code: cleanCode, _id: { $ne: id } }).select('_id').lean();
        if (conflict) {
          return res.status(400).json({
            success: false,
            message: `Brand code '${cleanCode}' is already in use by another brand.`
          });
        }
      }

      const finalEmail =
        contact_email !== undefined
          ? contact_email
            ? contact_email.trim()
            : null
          : brand.contactEmail;
      if (finalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(finalEmail)) {
        return res.status(400).json({ success: false, message: 'Please provide a valid contact email address.' });
      }

      brand.name = cleanName;
      brand.code = cleanCode;
      if (description !== undefined) brand.description = description ? description.trim() : '';
      brand.contactEmail = finalEmail;
      if (contact_phone !== undefined) brand.contactPhone = contact_phone ? contact_phone.trim() : null;
      if (operating_calendar !== undefined && OPERATING_CALENDARS.includes(operating_calendar)) {
        brand.operatingCalendar = operating_calendar;
      }
      if (allocation_type !== undefined && ALLOCATION_TYPES.includes(allocation_type)) {
        brand.allocationType = allocation_type;
      }
      if (sla_target !== undefined) brand.slaTarget = parseFloat(sla_target) || brand.slaTarget;
      if (status !== undefined && BRAND_STATUSES.includes(status.toUpperCase())) {
        brand.status = status.toUpperCase();
      }

      await brand.save();

      await logAuditEvent(req.user.id, 'UPDATE_BRAND', 'BRANDS', id, `Updated brand details for '${cleanName}' (ID: ${id})`);

      return res.json({
        success: true,
        message: `Brand '${cleanName}' updated successfully.`,
        brand: serializeBrandSummary(brand.toObject())
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(400).json({ success: false, message: 'Brand name or code already exists.' });
      }
      console.error('[brandController.updateBrand Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update brand.' });
    }
  },

  /**
   * Update Brand Status (Activate / Deactivate)
   * Safeguards historical employee assignments and roster records
   */
  updateBrandStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid brand ID specified.' });
      }

      if (!status || !BRAND_STATUSES.includes(status.toUpperCase())) {
        return res.status(400).json({ success: false, message: "Status must be either 'ACTIVE' or 'INACTIVE'." });
      }

      const brand = await Brand.findById(id);
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }

      const targetStatus = status.toUpperCase();
      const activeAssignments = await EmployeeAssignment.countDocuments({
        brandId: id,
        status: 'ACTIVE'
      });

      brand.status = targetStatus;
      await brand.save();

      await logAuditEvent(
        req.user.id,
        targetStatus === 'ACTIVE' ? 'ACTIVATE_BRAND' : 'DEACTIVATE_BRAND',
        'BRANDS',
        id,
        `Changed status of brand '${brand.name}' (ID: ${id}) to ${targetStatus}`
      );

      return res.json({
        success: true,
        message: `Brand '${brand.name}' is now marked as ${targetStatus}. Historical records and employee assignments have been preserved.`,
        brand: serializeBrandSummary(brand.toObject()),
        activeAssignmentsCount: activeAssignments
      });
    } catch (error) {
      console.error('[brandController.updateBrandStatus Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update brand status.' });
    }
  }
};

import mongoose from 'mongoose';
import {
  User,
  PodMembership,
  Brand,
  Process,
  BrandProcess,
  EmployeeAssignment
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const assignmentController = {
  getAssignments: async (req, res) => {
    try {
      const { search = '', userId, brandId, processId, podId, status, assignmentType, page = 1, limit = 10 } = req.query;
      const filter = {};

      if (req.user.role === 'EMPLOYEE') {
        filter.userId = req.user.id;
      } else if (req.user.role === 'POD_LEAD') {
        if (!req.user.podId || !isValidId(req.user.podId)) {
          return res.status(403).json({ success: false, message: 'You are not assigned to manage any active pod.' });
        }
        const podUserIds = await PodMembership.distinct('userId', { podId: req.user.podId });
        filter.userId = { $in: podUserIds };
      }

      if (userId && isValidId(userId)) filter.userId = userId;
      if (brandId && isValidId(brandId)) filter.brandId = brandId;
      if (processId && isValidId(processId)) filter.processId = processId;
      if (podId && req.user.role === 'ADMIN' && isValidId(podId)) {
        const podUserIds = await PodMembership.distinct('userId', { podId });
        filter.userId = { $in: podUserIds };
      }
      if (status && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) filter.status = status.toUpperCase();
      if (assignmentType && ['DEDICATED', 'SHARED'].includes(assignmentType.toUpperCase())) {
        filter.assignmentType = assignmentType.toUpperCase();
      }

      if (search && search.trim()) {
        const rx = new RegExp(escapeRegex(search.trim()), 'i');
        const [uMatches, bMatches, pMatches] = await Promise.all([
          User.find({ $or: [{ name: rx }, { employeeId: rx }] }).select('_id').lean(),
          Brand.find({ name: rx }).select('_id').lean(),
          Process.find({ name: rx }).select('_id').lean()
        ]);
        filter.$or = [
          { userId: { $in: uMatches.map((u) => u._id) } },
          { brandId: { $in: bMatches.map((b) => b._id) } },
          { processId: { $in: pMatches.map((p) => p._id) } }
        ];
      }

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitVal = Math.max(1, parseInt(limit, 10) || 10);
      const skip = (pageNum - 1) * limitVal;

      const [total, docs] = await Promise.all([
        EmployeeAssignment.countDocuments(filter),
        EmployeeAssignment.find(filter)
          .populate('userId', 'employeeId name email isActive')
          .populate('brandId', 'name code status')
          .populate('processId', 'name code status')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limitVal)
          .lean()
      ]);

      const uids = docs.filter((d) => d.userId).map((d) => d.userId._id);
      const memberships = uids.length
        ? await PodMembership.find({ userId: { $in: uids } }).populate('podId', 'name').lean()
        : [];
      const podMap = new Map(memberships.map((m) => [m.userId.toString(), m.podId]));

      const assignments = docs.map((ea) => {
        const uid = ea.userId?._id?.toString() || null;
        const pod = uid ? podMap.get(uid) : null;
        return {
          id: ea._id.toString(),
          user_id: uid,
          employee_id: ea.userId?.employeeId || null,
          employee_name: ea.userId?.name || null,
          employee_email: ea.userId?.email || null,
          employee_active: Boolean(ea.userId?.isActive),
          pod_id: pod?._id?.toString() || null,
          pod_name: pod?.name || null,
          brand_id: ea.brandId?._id?.toString() || null,
          brand_name: ea.brandId?.name || null,
          brand_code: ea.brandId?.code || null,
          brand_status: ea.brandId?.status || null,
          process_id: ea.processId?._id?.toString() || null,
          process_name: ea.processId?.name || null,
          process_code: ea.processId?.code || null,
          process_status: ea.processId?.status || null,
          assignment_type: ea.assignmentType,
          is_primary: Boolean(ea.isPrimary),
          start_date: ea.startDate,
          end_date: ea.endDate,
          status: ea.status,
          created_at: ea.createdAt
        };
      });

      return res.json({
        success: true,
        assignments,
        pagination: { total, page: pageNum, limit: limitVal, totalPages: Math.ceil(total / limitVal) || 1 }
      });
    } catch (error) {
      console.error('[assignmentController.getAssignments Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve assignments.' });
    }
  },

  createAssignment: async (req, res) => {
    try {
      const { userId, employeeId, brandId, processId, assignmentType = 'DEDICATED', isPrimary = true, startDate = null, endDate = null } = req.body;

      let employee = null;
      if (isValidId(userId)) {
        employee = await User.findById(userId).lean();
      } else if (employeeId) {
        employee = await User.findOne({ employeeId: employeeId.trim() }).lean();
      }
      if (!employee) return res.status(404).json({ success: false, message: 'Selected employee does not exist.' });
      if (!employee.isActive) {
        return res.status(400).json({ success: false, message: `Cannot assign inactive employee '${employee.name}'.` });
      }

      if (req.user.role === 'POD_LEAD') {
        const podMember = await PodMembership.exists({ podId: req.user.podId, userId: employee._id });
        if (!podMember) {
          return res.status(403).json({ success: false, message: 'Forbidden. You can only assign employees who belong to your pod.' });
        }
      }

      if (!isValidId(brandId) || !isValidId(processId)) {
        return res.status(400).json({ success: false, message: 'Valid brandId and processId are required.' });
      }

      const [brand, proc] = await Promise.all([
        Brand.findById(brandId).lean(),
        Process.findById(processId).lean()
      ]);
      if (!brand) return res.status(404).json({ success: false, message: 'Selected brand does not exist.' });
      if (!proc) return res.status(404).json({ success: false, message: 'Selected process does not exist.' });
      if (brand.status !== 'ACTIVE') {
        return res.status(400).json({ success: false, message: `Cannot assign employee to INACTIVE brand '${brand.name}'.` });
      }

      await BrandProcess.findOneAndUpdate(
        { brandId, processId },
        { $setOnInsert: { brandId, processId, status: 'ACTIVE', minStaffing: 1, targetStaffing: 1 } },
        { upsert: true, returnDocument: 'after' }
      );

      const dup = await EmployeeAssignment.exists({ userId: employee._id, brandId, processId, status: 'ACTIVE' });
      if (dup) {
        return res.status(400).json({
          success: false,
          message: `Employee '${employee.name}' is already actively assigned to '${brand.name} - ${proc.name}'.`
        });
      }

      if (isPrimary) {
        await EmployeeAssignment.updateMany({ userId: employee._id }, { $set: { isPrimary: false } });
      }

      const cleanType = ['DEDICATED', 'SHARED'].includes(assignmentType.toUpperCase()) ? assignmentType.toUpperCase() : 'DEDICATED';
      const created = await EmployeeAssignment.create({
        userId: employee._id,
        brandId,
        processId,
        assignmentType: cleanType,
        isPrimary: Boolean(isPrimary),
        startDate: startDate || new Date().toISOString().slice(0, 10),
        endDate: endDate || null,
        status: 'ACTIVE'
      });

      await logAuditEvent(req.user.id, 'ADD_ASSIGNMENT', 'EMPLOYEE_ASSIGNMENT', created._id.toString(), `Assigned employee ${employee.name} to ${brand.name} - ${proc.name}`);

      return res.status(201).json({
        success: true,
        message: `Employee '${employee.name}' successfully assigned to '${brand.name} - ${proc.name}'.`,
        assignment: {
          id: created._id.toString(),
          user_id: employee._id.toString(),
          employee_name: employee.name,
          employee_id: employee.employeeId || null,
          brand_id: brandId,
          brand_name: brand.name,
          brand_code: brand.code,
          process_id: processId,
          process_name: proc.name,
          process_code: proc.code,
          assignment_type: created.assignmentType,
          is_primary: Boolean(created.isPrimary),
          start_date: created.startDate,
          end_date: created.endDate,
          status: created.status
        }
      });
    } catch (error) {
      console.error('[assignmentController.createAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create employee assignment.' });
    }
  },

  updateAssignment: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid assignment ID.' });

      const existing = await EmployeeAssignment.findById(id);
      if (!existing) return res.status(404).json({ success: false, message: 'Assignment record not found.' });

      const { assignmentType, isPrimary, startDate, endDate, status } = req.body;
      if (isPrimary && !existing.isPrimary) {
        await EmployeeAssignment.updateMany({ userId: existing.userId }, { $set: { isPrimary: false } });
      }
      if (assignmentType !== undefined && ['DEDICATED', 'SHARED'].includes(assignmentType.toUpperCase())) {
        existing.assignmentType = assignmentType.toUpperCase();
      }
      if (isPrimary !== undefined) existing.isPrimary = Boolean(isPrimary);
      if (startDate !== undefined) existing.startDate = startDate;
      if (endDate !== undefined) existing.endDate = endDate;
      if (status !== undefined && ['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        existing.status = status.toUpperCase();
      }
      await existing.save();

      await logAuditEvent(req.user.id, 'UPDATE_ASSIGNMENT', 'EMPLOYEE_ASSIGNMENT', id, `Updated assignment #${id}`);
      return res.json({ success: true, message: 'Assignment updated successfully.' });
    } catch (error) {
      console.error('[assignmentController.updateAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update assignment.' });
    }
  },

  updateAssignmentStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid assignment ID.' });
      if (!status || !['ACTIVE', 'INACTIVE'].includes(status.toUpperCase())) {
        return res.status(400).json({ success: false, message: "Status must be 'ACTIVE' or 'INACTIVE'." });
      }
      const targetStatus = status.toUpperCase();
      const updated = await EmployeeAssignment.findByIdAndUpdate(id, { $set: { status: targetStatus } });
      if (!updated) return res.status(404).json({ success: false, message: 'Assignment record not found.' });

      await logAuditEvent(req.user.id, 'UPDATE_ASSIGNMENT', 'EMPLOYEE_ASSIGNMENT', id, `Changed assignment #${id} status to ${targetStatus}`);
      return res.json({ success: true, message: `Assignment status changed to ${targetStatus}.`, assignmentId: id, status: targetStatus });
    } catch (error) {
      console.error('[assignmentController.updateAssignmentStatus Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update assignment status.' });
    }
  },

  deleteAssignment: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid assignment ID.' });
      const deleted = await EmployeeAssignment.findByIdAndDelete(id);
      if (!deleted) return res.status(404).json({ success: false, message: 'Assignment record not found.' });

      await logAuditEvent(req.user.id, 'DELETE_ASSIGNMENT', 'EMPLOYEE_ASSIGNMENT', id, `Removed assignment #${id}`);
      return res.json({ success: true, message: 'Assignment removed successfully.' });
    } catch (error) {
      console.error('[assignmentController.deleteAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to remove assignment.' });
    }
  }
};

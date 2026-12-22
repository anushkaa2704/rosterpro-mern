import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  User,
  USER_STATUSES,
  Pod,
  PodMembership,
  Brand,
  Process,
  BrandProcess,
  EmployeeAssignment,
  RosterAssignment
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeEmployee(userDoc, membership, pod, lead, primaryAssignment, includeAdminNotes) {
  const row = {
    id: userDoc._id.toString(),
    employee_id: userDoc.employeeId || null,
    name: userDoc.name,
    email: userDoc.email,
    phone: userDoc.phone || null,
    avatar_url: userDoc.avatarUrl || null,
    designation: userDoc.designation || null,
    department: userDoc.department || null,
    employment_type: userDoc.employmentType || null,
    status: userDoc.status,
    joining_date: userDoc.joiningDate || null,
    work_location: userDoc.workLocation || null,
    is_active: Boolean(userDoc.isActive),
    created_at: userDoc.createdAt,
    updated_at: userDoc.updatedAt,
    role: userDoc.role,
    role_id: userDoc.role === 'ADMIN' ? 1 : userDoc.role === 'POD_LEAD' ? 2 : 3,
    pod_id: pod ? pod._id.toString() : null,
    pod_name: pod ? pod.name : null,
    pod_code: pod ? pod.code : null,
    is_lead: Boolean(membership?.isLead || userDoc.isLead),
    pod_lead_name: lead ? lead.name : null,
    pod_lead_email: lead ? lead.email : null,
    primary_brand_id: primaryAssignment?.brandId?._id?.toString() || null,
    primary_brand_name: primaryAssignment?.brandId?.name || null,
    primary_brand_code: primaryAssignment?.brandId?.code || null,
    primary_process_id: primaryAssignment?.processId?._id?.toString() || null,
    primary_process_name: primaryAssignment?.processId?.name || null,
    primary_process_code: primaryAssignment?.processId?.code || null,
    assignment_type: primaryAssignment?.assignmentType || null
  };

  if (includeAdminNotes) {
    row.admin_notes = userDoc.adminNotes || null;
  }

  return row;
}

async function resolveProcessId(inputProcId, brandId) {
  if (inputProcId && mongoose.Types.ObjectId.isValid(inputProcId)) {
    const exists = await Process.findById(inputProcId).select('_id').lean();
    if (exists) return exists._id;
  }
  if (brandId && mongoose.Types.ObjectId.isValid(brandId)) {
    const bp = await BrandProcess.findOne({ brandId }).select('processId').lean();
    if (bp) return bp.processId;
  }
  const first = await Process.findOne({}).select('_id').lean();
  return first ? first._id : null;
}

export const employeeManagementController = {
  /**
   * Helper: Generate Next Sequential Employee ID (e.g. EMP-1031)
   */
  generateNextEmployeeId: async () => {
    const employees = await User.find({ employeeId: /^EMP-\d+$/ })
      .select('employeeId')
      .lean();

    if (!employees.length) {
      return 'EMP-1001';
    }

    let maxNum = 1000;
    for (const emp of employees) {
      const match = emp.employeeId?.match(/EMP-(\d+)/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `EMP-${maxNum + 1}`;
  },

  /**
   * List Employees with Filters, Search, Sorting, and Pagination
   * Scoped by Role: Admin (all), Pod Lead (own pod only)
   */
  getEmployees: async (req, res) => {
    try {
      const {
        search = '',
        podId,
        status,
        designation,
        role,
        sortBy = 'name',
        sortOrder = 'ASC',
        page = 1,
        limit = 10
      } = req.query;

      const userRole = req.user.role;
      const userPodId = req.user.podId;

      const filter = {};
      let statsFilter = { role: { $in: ['POD_LEAD', 'EMPLOYEE'] } };

      if (userRole === 'POD_LEAD') {
        if (!userPodId || !mongoose.Types.ObjectId.isValid(userPodId)) {
          return res.status(403).json({
            success: false,
            message: 'You are not assigned to manage any active pod.'
          });
        }
        const podUserIds = await PodMembership.distinct('userId', { podId: userPodId });
        filter._id = { $in: podUserIds };
        filter.role = { $in: ['POD_LEAD', 'EMPLOYEE'] };
        statsFilter = { _id: { $in: podUserIds }, role: { $in: ['POD_LEAD', 'EMPLOYEE'] } };
      } else {
        if (role === 'EMPLOYEE' || role === 'POD_LEAD' || role === 'ADMIN') {
          filter.role = role;
        } else {
          filter.role = { $in: ['POD_LEAD', 'EMPLOYEE'] };
        }

        if (podId && podId !== 'ALL') {
          if (!mongoose.Types.ObjectId.isValid(podId)) {
            return res.json({
              success: true,
              employees: [],
              stats: { totalEmployees: 0, activeEmployees: 0, inactiveEmployees: 0, onLeaveEmployees: 0 },
              pagination: { page: 1, limit: 10, total: 0, totalPages: 1 }
            });
          }
          const podUserIds = await PodMembership.distinct('userId', { podId });
          filter._id = { $in: podUserIds };
        }
      }

      if (status && status !== 'ALL') {
        filter.status = status.toUpperCase();
      }

      if (designation && designation !== 'ALL') {
        filter.designation = designation;
      }

      if (search && search.trim() !== '') {
        const rx = new RegExp(escapeRegex(search.trim()), 'i');
        const matchingBrands = await Brand.find({ name: rx }).select('_id').lean();
        const brandUserIds = matchingBrands.length
          ? await EmployeeAssignment.distinct('userId', {
              brandId: { $in: matchingBrands.map((b) => b._id) },
              isPrimary: true
            })
          : [];

        const searchOr = [
          { name: rx },
          { email: rx },
          { employeeId: rx },
          { phone: rx }
        ];
        if (brandUserIds.length) {
          searchOr.push({ _id: { $in: brandUserIds } });
        }
        filter.$or = searchOr;
      }

      const validSortCols = {
        name: 'name',
        employee_id: 'employeeId',
        joining_date: 'joiningDate',
        status: 'status'
      };
      const sortColumn = validSortCols[sortBy] || 'name';
      const order = sortOrder.toUpperCase() === 'DESC' ? -1 : 1;

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 10));
      const skip = (pageNum - 1) * limitNum;

      const [totalCount, userDocs, statsAgg] = await Promise.all([
        User.countDocuments(filter),
        User.find(filter)
          .sort({ [sortColumn]: order })
          .skip(skip)
          .limit(limitNum)
          .lean(),
        User.aggregate([
          { $match: statsFilter },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              active: { $sum: { $cond: [{ $eq: ['$status', 'ACTIVE'] }, 1, 0] } },
              inactive: { $sum: { $cond: [{ $eq: ['$status', 'INACTIVE'] }, 1, 0] } },
              onLeave: { $sum: { $cond: [{ $eq: ['$status', 'ON_LEAVE'] }, 1, 0] } }
            }
          }
        ])
      ]);

      const userIds = userDocs.map((u) => u._id);

      const [memberships, primaryAssignments] = await Promise.all([
        userIds.length
          ? PodMembership.find({ userId: { $in: userIds } })
              .populate({
                path: 'podId',
                populate: { path: 'leadId', select: 'name email' }
              })
              .lean()
          : [],
        userIds.length
          ? EmployeeAssignment.find({ userId: { $in: userIds }, isPrimary: true })
              .populate('brandId', 'name code')
              .populate('processId', 'name code')
              .lean()
          : []
      ]);

      const membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));
      const primaryMap = new Map(primaryAssignments.map((a) => [a.userId.toString(), a]));

      const employees = userDocs.map((u) => {
        const key = u._id.toString();
        const m = membershipMap.get(key);
        const pod = m?.podId || null;
        const lead = pod?.leadId || null;
        const pa = primaryMap.get(key) || null;
        return serializeEmployee(u, m, pod, lead, pa, userRole === 'ADMIN');
      });

      const statsResult = statsAgg[0] || {};

      return res.json({
        success: true,
        employees,
        stats: {
          totalEmployees: statsResult.total || 0,
          activeEmployees: statsResult.active || 0,
          inactiveEmployees: statsResult.inactive || 0,
          onLeaveEmployees: statsResult.onLeave || 0
        },
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalCount,
          totalPages: Math.ceil(totalCount / limitNum) || 1
        }
      });
    } catch (error) {
      console.error('[GetEmployees Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve employees directory.' });
    }
  },

  /**
   * Get Detailed Employee Profile with Assignments, Recent Roster & Leaves
   */
  getEmployeeById: async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid employee ID.' });
      }

      const userRole = req.user.role;
      const userPodId = req.user.podId;

      const userDoc = await User.findById(id).lean();
      if (!userDoc) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      const membership = await PodMembership.findOne({ userId: id })
        .populate({
          path: 'podId',
          populate: { path: 'leadId', select: 'name email' }
        })
        .lean();

      const pod = membership?.podId || null;
      const employeePodId = pod ? pod._id.toString() : null;

      if (userRole === 'EMPLOYEE' && String(req.user.id) !== String(id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: You can only view your own employee profile.'
        });
      }

      if (userRole === 'POD_LEAD' && (!employeePodId || employeePodId !== String(userPodId))) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: This employee is not a member of your assigned pod.'
        });
      }

      const [assignmentDocs, recentRosterDocs] = await Promise.all([
        EmployeeAssignment.find({ userId: id })
          .populate('brandId', 'name code operatingCalendar')
          .populate('processId', 'name code')
          .sort({ isPrimary: -1, createdAt: 1 })
          .lean(),
        RosterAssignment.find({ userId: id })
          .populate('brandId', 'name code')
          .populate('processId', 'code')
          .sort({ date: 1 })
          .limit(15)
          .lean()
      ]);

      const assignments = assignmentDocs
        .filter((ea) => ea.brandId && ea.processId)
        .map((ea) => ({
          id: ea._id.toString(),
          brand_id: ea.brandId._id.toString(),
          brand_name: ea.brandId.name,
          brand_code: ea.brandId.code,
          operating_calendar: ea.brandId.operatingCalendar,
          process_id: ea.processId._id.toString(),
          process_name: ea.processId.name,
          process_code: ea.processId.code,
          assignment_type: ea.assignmentType,
          is_primary: ea.isPrimary,
          start_date: ea.startDate,
          end_date: ea.endDate,
          status: ea.status,
          created_at: ea.createdAt
        }));

      const recentRoster = recentRosterDocs.map((rs) => ({
        id: rs._id.toString(),
        date: rs.date,
        shift_type: rs.shiftType,
        status: rs.status,
        brand_name: rs.brandId?.name || null,
        brand_code: rs.brandId?.code || null,
        process_code: rs.processId?.code || null
      }));

      // LeaveRequest and AuditLog models land in Phase 4
      let leaveHistory = [];
      const LeaveRequest = mongoose.models.LeaveRequest;
      if (LeaveRequest) {
        leaveHistory = await LeaveRequest.find({ userId: id })
          .sort({ createdAt: -1 })
          .limit(10)
          .lean();
      }

      let auditHistory = [];
      const AuditLog = mongoose.models.AuditLog;
      if (userRole === 'ADMIN' && AuditLog) {
        const logs = await AuditLog.find({ entityId: id, entityType: 'USERS' })
          .populate('userId', 'name email')
          .sort({ createdAt: -1 })
          .limit(10)
          .lean();
        auditHistory = logs.map((al) => ({
          id: al._id.toString(),
          action: al.action,
          details: al.details,
          created_at: al.createdAt,
          actor_name: al.userId?.name || null,
          actor_email: al.userId?.email || null
        }));
      }

      const employee = serializeEmployee(
        userDoc,
        membership,
        pod,
        pod?.leadId || null,
        assignmentDocs.find((a) => a.isPrimary) || null,
        userRole === 'ADMIN'
      );

      return res.json({
        success: true,
        employee: {
          ...employee,
          assignments,
          recentRoster,
          leaveHistory,
          auditHistory
        }
      });
    } catch (error) {
      console.error('[GetEmployeeById Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve employee profile.' });
    }
  },

  /**
   * Create New Employee Account & Assignments (Admin Only)
   */
  createEmployee: async (req, res) => {
    try {
      const {
        name,
        email,
        phone,
        employeeId,
        role = 'EMPLOYEE',
        roleId,
        designation,
        department = 'Operations',
        employmentType = 'FULL_TIME',
        status = 'ACTIVE',
        joiningDate,
        workLocation = 'Headquarters / Hybrid',
        adminNotes,
        podId,
        primaryBrandId,
        primaryProcessId,
        secondaryBrandId,
        secondaryProcessId,
        password
      } = req.body;

      if (!name || name.trim() === '') {
        return res.status(400).json({ success: false, message: 'Employee full name is required.' });
      }
      if (!email || !email.includes('@')) {
        return res.status(400).json({ success: false, message: 'A valid corporate email address is required.' });
      }
      if (!podId || !mongoose.Types.ObjectId.isValid(podId)) {
        return res.status(400).json({ success: false, message: 'Please select a valid operational pod.' });
      }

      const isPodLead = role === 'POD_LEAD' || roleId === 2 || role === '2';
      const targetRole = isPodLead ? 'POD_LEAD' : 'EMPLOYEE';
      const targetRoleId = isPodLead ? 2 : 3;

      if (!isPodLead && (!primaryBrandId || !primaryProcessId)) {
        return res.status(400).json({
          success: false,
          message: 'Primary brand and primary operational process must be configured.'
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existingEmail = await User.exists({ email: normalizedEmail });
      if (existingEmail) {
        return res.status(400).json({
          success: false,
          message: `An employee account with email '${email.trim()}' already exists.`
        });
      }

      let finalEmpId = employeeId
        ? employeeId.trim().toUpperCase()
        : await employeeManagementController.generateNextEmployeeId();
      if (await User.exists({ employeeId: finalEmpId })) {
        finalEmpId = await employeeManagementController.generateNextEmployeeId();
      }

      const targetPod = await Pod.findById(podId).select('name').lean();
      if (!targetPod) {
        return res.status(400).json({ success: false, message: 'The selected operational pod does not exist.' });
      }

      const finalDesignation =
        designation && designation.trim() !== ''
          ? designation.trim()
          : isPodLead
          ? 'Pod Lead / Supervisor'
          : 'Customer Experience Specialist';

      const defaultPassword = isPodLead ? 'PodLead123!' : 'Employee123!';
      const rawPassword = password && password.trim() !== '' ? password.trim() : defaultPassword;
      const passwordHash = await bcrypt.hash(rawPassword, 10);

      const finalStatus = USER_STATUSES.includes(status) ? status : 'ACTIVE';
      const isActive = finalStatus !== 'INACTIVE';
      const finalJoiningDate = joiningDate || new Date().toISOString().slice(0, 10);

      const newUser = await User.create({
        employeeId: finalEmpId,
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: targetRole,
        podId,
        isLead: isPodLead,
        phone: phone ? phone.trim() : null,
        designation: finalDesignation,
        department: department.trim(),
        employmentType,
        status: finalStatus,
        joiningDate: new Date(finalJoiningDate),
        workLocation: workLocation.trim(),
        adminNotes: adminNotes ? adminNotes.trim() : null,
        isActive
      });

      await PodMembership.create({
        podId,
        userId: newUser._id,
        isLead: isPodLead
      });

      if (isPodLead) {
        await Pod.updateOne({ _id: podId }, { $set: { leadId: newUser._id } });
      }

      if (primaryBrandId && mongoose.Types.ObjectId.isValid(primaryBrandId)) {
        const validPrimaryProcId = await resolveProcessId(primaryProcessId, primaryBrandId);
        if (validPrimaryProcId && (!isPodLead || (primaryBrandId && primaryProcessId))) {
          await EmployeeAssignment.create({
            userId: newUser._id,
            brandId: primaryBrandId,
            processId: validPrimaryProcId,
            assignmentType: 'DEDICATED',
            isPrimary: true,
            startDate: finalJoiningDate,
            status: 'ACTIVE'
          });
        }
      }

      if (secondaryBrandId && mongoose.Types.ObjectId.isValid(secondaryBrandId)) {
        const validSecProcId = await resolveProcessId(secondaryProcessId, secondaryBrandId);
        if (validSecProcId) {
          await EmployeeAssignment.create({
            userId: newUser._id,
            brandId: secondaryBrandId,
            processId: validSecProcId,
            assignmentType: 'SHARED',
            isPrimary: false,
            startDate: finalJoiningDate,
            status: 'ACTIVE'
          });
        }
      }

      await logAuditEvent(
        req.user.id,
        isPodLead ? 'CREATE_POD_LEAD' : 'CREATE_EMPLOYEE',
        'USERS',
        newUser._id.toString(),
        `Admin created ${isPodLead ? 'Pod Lead' : 'Employee'} ${finalEmpId} (${name.trim()}) in ${targetPod.name} (Status: ${finalStatus})`
      );

      return res.status(201).json({
        success: true,
        message: `${isPodLead ? 'Pod Lead' : 'Employee'} ${name.trim()} (${finalEmpId}) created successfully.`,
        employee: {
          id: newUser._id.toString(),
          employeeId: finalEmpId,
          name: newUser.name,
          email: newUser.email,
          role: targetRole,
          roleId: targetRoleId,
          podId,
          status: finalStatus,
          initialPassword: rawPassword
        }
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(400).json({ success: false, message: 'Email or employee ID already exists.' });
      }
      console.error('[CreateEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create employee.' });
    }
  },

  /**
   * Edit Existing Employee Record
   */
  updateEmployee: async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid employee ID.' });
      }

      const userRole = req.user.role;
      const userPodId = req.user.podId;

      const employee = await User.findById(id);
      if (!employee) {
        return res.status(404).json({ success: false, message: 'Employee record not found.' });
      }

      if (userRole === 'POD_LEAD') {
        const podCheck = await PodMembership.findOne({ userId: id }).select('podId').lean();
        if (!podCheck || String(podCheck.podId) !== String(userPodId)) {
          return res.status(403).json({
            success: false,
            message: 'Access denied: You can only edit employees in your assigned pod.'
          });
        }
      }

      const {
        name,
        phone,
        designation,
        department,
        employmentType,
        status,
        joiningDate,
        workLocation,
        adminNotes,
        podId,
        primaryBrandId,
        primaryProcessId,
        secondaryBrandId,
        secondaryProcessId
      } = req.body;

      if (name !== undefined) employee.name = name.trim();
      if (phone !== undefined) employee.phone = phone ? phone.trim() : null;
      if (designation !== undefined) employee.designation = designation.trim();
      if (department !== undefined) employee.department = department.trim();
      if (employmentType !== undefined) employee.employmentType = employmentType;
      if (status !== undefined && USER_STATUSES.includes(status)) {
        employee.status = status;
        employee.isActive = status !== 'INACTIVE';
      }
      if (joiningDate !== undefined) employee.joiningDate = new Date(joiningDate);
      if (workLocation !== undefined) employee.workLocation = workLocation.trim();
      if (adminNotes !== undefined) employee.adminNotes = adminNotes ? adminNotes.trim() : null;

      const startDateStr =
        joiningDate ||
        (employee.joiningDate instanceof Date
          ? employee.joiningDate.toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10));

      if (userRole === 'ADMIN' && podId !== undefined && podId !== null && mongoose.Types.ObjectId.isValid(podId)) {
        const currentPodMembership = await PodMembership.findOne({ userId: id }).select('podId').lean();
        if (!currentPodMembership || String(currentPodMembership.podId) !== String(podId)) {
          await PodMembership.deleteMany({ userId: id });
          await PodMembership.create({ podId, userId: id, isLead: false });
          employee.podId = podId;

          await logAuditEvent(
            req.user.id,
            'CHANGE_POD',
            'USERS',
            id,
            `Admin changed pod for ${employee.name} to Pod ID ${podId}`
          );
        }
      }

      await employee.save();

      if (
        userRole === 'ADMIN' &&
        primaryBrandId &&
        primaryProcessId &&
        mongoose.Types.ObjectId.isValid(primaryBrandId) &&
        mongoose.Types.ObjectId.isValid(primaryProcessId)
      ) {
        await EmployeeAssignment.deleteMany({ userId: id, isPrimary: true });
        await EmployeeAssignment.create({
          userId: id,
          brandId: primaryBrandId,
          processId: primaryProcessId,
          assignmentType: 'DEDICATED',
          isPrimary: true,
          startDate: startDateStr,
          status: 'ACTIVE'
        });
      }

      if (userRole === 'ADMIN' && secondaryBrandId !== undefined) {
        await EmployeeAssignment.deleteMany({ userId: id, isPrimary: false });
        if (
          secondaryBrandId &&
          secondaryProcessId &&
          mongoose.Types.ObjectId.isValid(secondaryBrandId) &&
          mongoose.Types.ObjectId.isValid(secondaryProcessId)
        ) {
          await EmployeeAssignment.create({
            userId: id,
            brandId: secondaryBrandId,
            processId: secondaryProcessId,
            assignmentType: 'SHARED',
            isPrimary: false,
            startDate: startDateStr,
            status: 'ACTIVE'
          });
        }
      }

      await logAuditEvent(
        req.user.id,
        'UPDATE_EMPLOYEE',
        'USERS',
        id,
        `${req.user.role} updated profile details for ${employee.name} (Status: ${employee.status})`
      );

      return res.json({
        success: true,
        message: 'Employee updated successfully.'
      });
    } catch (error) {
      console.error('[UpdateEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update employee.' });
    }
  },

  /**
   * Update / Toggle Employee Status (ACTIVE, INACTIVE, ON_LEAVE)
   */
  updateEmployeeStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid employee ID.' });
      }
      if (!USER_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Status must be 'ACTIVE', 'INACTIVE', or 'ON_LEAVE'."
        });
      }

      const user = await User.findById(id);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      const previousStatus = user.status;
      user.status = status;
      user.isActive = status !== 'INACTIVE';
      await user.save();

      await logAuditEvent(
        req.user.id,
        status === 'INACTIVE' ? 'DEACTIVATE_EMPLOYEE' : 'UPDATE_STATUS',
        'USERS',
        id,
        `Status changed from ${previousStatus} to ${status} for ${user.name}`
      );

      return res.json({
        success: true,
        message: `Employee status successfully set to ${status}.`
      });
    } catch (error) {
      console.error('[UpdateEmployeeStatus Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update employee status.' });
    }
  },

  /**
   * Sub-resource: List Employee Assignments
   */
  getAssignments: async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid employee ID.' });
      }

      const docs = await EmployeeAssignment.find({ userId: id })
        .populate('brandId', 'name code')
        .populate('processId', 'name code')
        .sort({ isPrimary: -1, createdAt: 1 })
        .lean();

      const assignments = docs
        .filter((ea) => ea.brandId && ea.processId)
        .map((ea) => ({
          id: ea._id.toString(),
          brand_id: ea.brandId._id.toString(),
          brand_name: ea.brandId.name,
          brand_code: ea.brandId.code,
          process_id: ea.processId._id.toString(),
          process_name: ea.processId.name,
          process_code: ea.processId.code,
          assignment_type: ea.assignmentType,
          is_primary: ea.isPrimary,
          start_date: ea.startDate,
          end_date: ea.endDate,
          status: ea.status
        }));

      return res.json({ success: true, assignments });
    } catch (error) {
      console.error('[GetAssignments Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve assignments.' });
    }
  },

  /**
   * Sub-resource: Add New Brand & Process Assignment
   */
  addAssignment: async (req, res) => {
    try {
      const { id } = req.params;
      const { brandId, processId, assignmentType = 'DEDICATED', isPrimary = false, startDate } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id) || !brandId || !processId) {
        return res.status(400).json({ success: false, message: 'Valid Employee ID, Brand ID, and Process ID are required.' });
      }

      const primaryFlag = isPrimary === 1 || isPrimary === true;
      if (primaryFlag) {
        await EmployeeAssignment.updateMany({ userId: id }, { $set: { isPrimary: false } });
      }

      const created = await EmployeeAssignment.create({
        userId: id,
        brandId,
        processId,
        assignmentType,
        isPrimary: primaryFlag,
        startDate: startDate || new Date().toISOString().slice(0, 10),
        status: 'ACTIVE'
      });

      await logAuditEvent(req.user.id, 'ADD_ASSIGNMENT', 'USERS', id, `Added brand assignment (Brand ${brandId}, Process ${processId})`);

      return res.status(201).json({
        success: true,
        message: 'Assignment added successfully.',
        assignmentId: created._id.toString()
      });
    } catch (error) {
      console.error('[AddAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create assignment.' });
    }
  },

  /**
   * Sub-resource: Update Assignment
   */
  updateAssignment: async (req, res) => {
    try {
      const { id, assignmentId } = req.params;
      const { assignmentType, isPrimary, status, endDate } = req.body;

      if (!mongoose.Types.ObjectId.isValid(assignmentId) || !mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid assignment or employee ID.' });
      }

      const existing = await EmployeeAssignment.findOne({ _id: assignmentId, userId: id });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Assignment not found.' });
      }

      if (isPrimary === 1 || isPrimary === true) {
        await EmployeeAssignment.updateMany({ userId: id }, { $set: { isPrimary: false } });
      }

      if (assignmentType !== undefined) existing.assignmentType = assignmentType;
      if (isPrimary !== undefined) existing.isPrimary = Boolean(isPrimary);
      if (status !== undefined) existing.status = status;
      if (endDate !== undefined) existing.endDate = endDate;

      await existing.save();

      await logAuditEvent(req.user.id, 'UPDATE_ASSIGNMENT', 'USERS', id, `Updated assignment ${assignmentId}`);

      return res.json({ success: true, message: 'Assignment updated successfully.' });
    } catch (error) {
      console.error('[UpdateAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update assignment.' });
    }
  },

  /**
   * Sub-resource: Delete Secondary Assignment
   */
  deleteAssignment: async (req, res) => {
    try {
      const { id, assignmentId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(assignmentId) || !mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid assignment or employee ID.' });
      }

      const existing = await EmployeeAssignment.findOne({ _id: assignmentId, userId: id }).lean();
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Assignment not found.' });
      }

      if (existing.isPrimary) {
        return res.status(400).json({
          success: false,
          message: 'Cannot delete primary assignment. Please assign another primary first.'
        });
      }

      await EmployeeAssignment.deleteOne({ _id: assignmentId });
      await logAuditEvent(req.user.id, 'DELETE_ASSIGNMENT', 'USERS', id, `Deleted secondary assignment ${assignmentId}`);

      return res.json({ success: true, message: 'Assignment removed successfully.' });
    } catch (error) {
      console.error('[DeleteAssignment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to remove assignment.' });
    }
  }
};

import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  User,
  Pod,
  PodMembership,
  Brand,
  Process,
  BrandProcess,
  EmployeeAssignment,
  RosterAssignment,
  CoverageGap,
  RosterConflict,
  CalendarHoliday,
  WeeklyOff,
  CompOff,
  AvailabilityRestriction,
  LeaveRequest,
  EmployeeLeaveBalance,
  AuditLog
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';
import { analyticsService } from '../services/roster/analyticsService.js';
import { seedMongoDB } from '../database/seed.js';

const ROLE_ID_TO_NAME = {
  1: 'ADMIN',
  2: 'POD_LEAD',
  3: 'EMPLOYEE'
};

export const adminController = {
  /**
   * Organization-wide Dashboard Metrics (Phase 6 Live DB-Driven KPIs)
   */
  getMetrics: async (req, res) => {
    try {
      const kpis = await analyticsService.getOperationalKPIs({ role: 'ADMIN' });
      return res.json({
        success: true,
        metrics: {
          totalEmployees: kpis.activeEmployees,
          activeEmployees: kpis.activeEmployees,
          totalPods: kpis.totalPods,
          totalBrands: kpis.totalBrands,
          totalProcesses: kpis.totalProcesses,
          publishedRosters: kpis.publishedRosters,
          pendingLeaves: kpis.pendingLeaves,
          activeConflicts: kpis.openCriticalConflicts,
          coverageRate: kpis.coveragePercentage,
          totalGapsCount: kpis.totalGapsCount,
          currentMonth: kpis.activeRosterMonth
        }
      });
    } catch (error) {
      console.error('[Admin Metrics Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to load organization metrics.' });
    }
  },

  /**
   * Organization-wide Visual Analytics & Workforce Insights
   */
  getAnalytics: async (req, res) => {
    try {
      const { rosterId, versionId } = req.query;
      const analytics = await analyticsService.getRosterAnalytics({
        rosterId: rosterId && mongoose.Types.ObjectId.isValid(rosterId) ? rosterId : null,
        versionId: versionId && mongoose.Types.ObjectId.isValid(versionId) ? versionId : null
      });
      return res.json({ success: true, analytics });
    } catch (error) {
      console.error('[Admin Analytics Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to load analytics.' });
    }
  },

  /**
   * List All Employees (MongoDB)
   */
  getEmployees: async (req, res) => {
    try {
      const userDocs = await User.find({}).lean();
      const userIds = userDocs.map((u) => u._id);

      const [memberships, assignments] = await Promise.all([
        userIds.length
          ? PodMembership.find({ userId: { $in: userIds } })
              .populate('podId', 'name')
              .lean()
          : [],
        userIds.length
          ? EmployeeAssignment.find({ userId: { $in: userIds } })
              .populate('brandId', 'name')
              .populate('processId', 'code')
              .lean()
          : []
      ]);

      const membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));
      const assignmentMap = new Map();
      for (const a of assignments) {
        const key = a.userId.toString();
        const entry = assignmentMap.get(key) || { brands: new Set(), processes: new Set() };
        if (a.brandId?.name) entry.brands.add(a.brandId.name);
        if (a.processId?.code) entry.processes.add(a.processId.code);
        assignmentMap.set(key, entry);
      }

      const roleOrder = { ADMIN: 1, POD_LEAD: 2, EMPLOYEE: 3 };
      const employees = userDocs
        .map((u) => {
          const key = u._id.toString();
          const m = membershipMap.get(key);
          const a = assignmentMap.get(key);
          return {
            id: key,
            employee_id: u.employeeId || null,
            name: u.name,
            email: u.email,
            phone: u.phone || null,
            is_active: Boolean(u.isActive),
            created_at: u.createdAt,
            role: u.role,
            pod_id: m?.podId?._id?.toString() || (u.podId ? u.podId.toString() : null),
            pod_name: m?.podId?.name || null,
            is_lead: Boolean(m?.isLead || u.isLead),
            assigned_brands: a && a.brands.size ? Array.from(a.brands).join(',') : null,
            assigned_processes: a && a.processes.size ? Array.from(a.processes).join(',') : null
          };
        })
        .sort((a, b) => {
          const rDiff = (roleOrder[a.role] || 9) - (roleOrder[b.role] || 9);
          return rDiff !== 0 ? rDiff : a.name.localeCompare(b.name);
        });

      return res.json({ success: true, employees });
    } catch (error) {
      console.error('[GetEmployees Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve employees.' });
    }
  },

  /**
   * Create New Employee (MongoDB)
   */
  createEmployee: async (req, res) => {
    try {
      const { name, email, password, role, roleId, podId, brandId, processId } = req.body;

      if (!name || !email || !password) {
        return res.status(400).json({ success: false, message: 'Name, email and password are required.' });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existing = await User.exists({ email: normalizedEmail });
      if (existing) {
        return res.status(400).json({ success: false, message: 'An employee with this email already exists.' });
      }

      const hash = await bcrypt.hash(password, 10);
      const targetRole = role && ['ADMIN', 'POD_LEAD', 'EMPLOYEE'].includes(role)
        ? role
        : ROLE_ID_TO_NAME[parseInt(roleId, 10)] || 'EMPLOYEE';
      const isLead = targetRole === 'POD_LEAD';

      const newUser = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: hash,
        role: targetRole,
        podId: podId && mongoose.Types.ObjectId.isValid(podId) ? podId : null,
        isLead,
        isActive: true,
        status: 'ACTIVE'
      });

      const newUserId = newUser._id.toString();

      if (podId && mongoose.Types.ObjectId.isValid(podId)) {
        await PodMembership.create({
          podId,
          userId: newUser._id,
          isLead
        });
        if (isLead) {
          await Pod.updateOne({ _id: podId }, { $set: { leadId: newUser._id } });
        }
      }

      if (brandId && processId && mongoose.Types.ObjectId.isValid(brandId)) {
        let validProcId = null;
        if (mongoose.Types.ObjectId.isValid(processId)) {
          const exists = await Process.findById(processId).select('_id').lean();
          validProcId = exists?._id || null;
        }
        if (!validProcId) {
          const first = await Process.findOne({}).select('_id').lean();
          validProcId = first?._id || null;
        }
        if (validProcId) {
          await EmployeeAssignment.create({
            userId: newUser._id,
            brandId,
            processId: validProcId,
            assignmentType: 'DEDICATED',
            isPrimary: true,
            status: 'ACTIVE'
          });
        }
      }

      await logAuditEvent(req.user.id, 'CREATE_USER', 'USERS', newUserId, `Admin created user ${normalizedEmail} with role ${targetRole}`);

      return res.status(201).json({
        success: true,
        message: 'Employee created successfully.',
        employeeId: newUserId
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(400).json({ success: false, message: 'An employee with this email already exists.' });
      }
      console.error('[CreateEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create employee.' });
    }
  },

  /**
   * Update Employee Account or Toggle Active Status (MongoDB)
   */
  updateEmployee: async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid employee ID.' });
      }

      const { name, email, isActive, role, roleId, podId } = req.body;

      const user = await User.findById(id);
      if (!user) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      if (name !== undefined) user.name = name.trim();
      if (email !== undefined) user.email = email.trim().toLowerCase();
      if (isActive !== undefined) {
        user.isActive = Boolean(isActive);
        user.status = user.isActive ? 'ACTIVE' : 'INACTIVE';
      }
      if (role !== undefined && ['ADMIN', 'POD_LEAD', 'EMPLOYEE'].includes(role)) {
        user.role = role;
      } else if (roleId !== undefined) {
        user.role = ROLE_ID_TO_NAME[parseInt(roleId, 10)] || user.role;
      }

      if (podId !== undefined) {
        await PodMembership.deleteMany({ userId: id });
        if (podId && mongoose.Types.ObjectId.isValid(podId)) {
          const isLead = user.role === 'POD_LEAD';
          await PodMembership.create({ podId, userId: id, isLead });
          user.podId = podId;
          user.isLead = isLead;
        } else {
          user.podId = null;
          user.isLead = false;
        }
      }

      await user.save();

      await logAuditEvent(req.user.id, 'UPDATE_USER', 'USERS', id, `Admin updated user ${id} (Active: ${user.isActive})`);

      return res.json({ success: true, message: 'Employee updated successfully.' });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(400).json({ success: false, message: 'Email is already in use.' });
      }
      console.error('[UpdateEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update employee.' });
    }
  },

  /**
   * List All Pods with Leads & Member Counts (MongoDB)
   */
  getPods: async (req, res) => {
    try {
      const [podDocs, memberCounts] = await Promise.all([
        Pod.find({}).populate('leadId', 'name email').sort({ createdAt: 1 }).lean(),
        PodMembership.aggregate([
          { $group: { _id: '$podId', count: { $sum: 1 } } }
        ])
      ]);

      const countMap = new Map(memberCounts.map((r) => [r._id.toString(), r.count]));

      const pods = podDocs.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        code: p.code,
        description: p.description || '',
        created_at: p.createdAt,
        lead_id: p.leadId?._id?.toString() || null,
        lead_name: p.leadId?.name || null,
        lead_email: p.leadId?.email || null,
        member_count: countMap.get(p._id.toString()) || 0
      }));

      return res.json({ success: true, pods });
    } catch (error) {
      console.error('[GetPods Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve pods.' });
    }
  },

  /**
   * List All Brands & Calendars (MongoDB)
   */
  getBrands: async (req, res) => {
    try {
      const brandDocs = await Brand.find({}).sort({ name: 1 }).lean();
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
              { $match: { brandId: { $in: brandIds } } },
              { $group: { _id: '$brandId', users: { $addToSet: '$userId' } } },
              { $project: { count: { $size: '$users' } } }
            ])
          : []
      ]);

      const processCountMap = new Map(processCounts.map((r) => [r._id.toString(), r.count]));
      const staffCountMap = new Map(staffCounts.map((r) => [r._id.toString(), r.count]));

      const brands = brandDocs.map((b) => {
        const key = b._id.toString();
        const staffCount = staffCountMap.get(key) || 0;
        return {
          id: key,
          name: b.name,
          code: b.code,
          operating_calendar: b.operatingCalendar,
          allocation_type: b.allocationType,
          sla_target: b.slaTarget,
          description: b.description || '',
          contact_email: b.contactEmail || null,
          contact_phone: b.contactPhone || null,
          status: b.status,
          created_at: b.createdAt,
          updated_at: b.updatedAt,
          process_count: processCountMap.get(key) || 0,
          assigned_staff_count: staffCount,
          assigned_employee_count: staffCount
        };
      });

      return res.json({ success: true, brands });
    } catch (error) {
      console.error('[GetBrands Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve brands.' });
    }
  },

  /**
   * List All Organization Leave Requests (MongoDB)
   */
  getLeaveRequests: async (req, res) => {
    try {
      const filter = {};
      if (req.query.status && req.query.status !== 'ALL') {
        filter.status = req.query.status.toUpperCase();
      }
      const docs = await LeaveRequest.find(filter)
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .lean();

      const uids = docs.filter((d) => d.userId).map((d) => d.userId._id);
      const memberships = uids.length
        ? await PodMembership.find({ userId: { $in: uids } }).populate('podId', 'name').lean()
        : [];
      const membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));

      const leaves = docs.map((lr) => {
        const uid = lr.userId?._id?.toString() || null;
        const m = uid ? membershipMap.get(uid) : null;
        return {
          id: lr._id.toString(),
          leave_type: lr.leaveType,
          start_date: lr.startDate,
          end_date: lr.endDate,
          reason: lr.reason,
          status: lr.status,
          pod_lead_recommendation: lr.podLeadRecommendation || null,
          review_notes: lr.reviewNotes || lr.approvalComments || null,
          created_at: lr.createdAt,
          user_id: uid,
          employee_name: lr.userId?.name || null,
          employee_email: lr.userId?.email || null,
          pod_id: m?.podId?._id?.toString() || null,
          pod_name: m?.podId?.name || null
        };
      });

      return res.json({ success: true, leaves });
    } catch (error) {
      console.error('[GetLeaveRequests Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve leave requests.' });
    }
  },

  /**
   * Approve or Reject Leave Request (MongoDB)
   */
  reviewLeaveRequest: async (req, res) => {
    try {
      const { id } = req.params;
      const { status, reviewNotes } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Invalid leave request ID.' });
      }
      if (!['APPROVED', 'REJECTED'].includes(status)) {
        return res.status(400).json({ success: false, message: "Status must be 'APPROVED' or 'REJECTED'." });
      }

      const leave = await LeaveRequest.findById(id);
      if (!leave) {
        return res.status(404).json({ success: false, message: 'Leave request not found.' });
      }

      const previousStatus = leave.status;
      leave.status = status;
      leave.approverId = req.user.id;
      leave.reviewedBy = req.user.id;
      leave.reviewNotes = reviewNotes || '';
      leave.approvalComments = reviewNotes || '';
      leave.reviewedAt = new Date();
      await leave.save();

      if (status === 'APPROVED') {
        try {
          const leaveYear = parseInt(leave.startDate.slice(0, 4), 10) || new Date().getFullYear();
          const bal = await EmployeeLeaveBalance.findOne({
            userId: leave.userId,
            leaveType: leave.leaveType,
            year: leaveYear
          });
          if (bal) {
            bal.pendingDays = Math.max(0, bal.pendingDays - leave.durationDays);
            bal.usedDays += leave.durationDays;
            bal.remainingDays = Math.max(0, bal.allocatedDays - bal.usedDays - bal.pendingDays);
            await bal.save();
          }
        } catch {
          // Non-blocking
        }
      }

      await logAuditEvent(
        req.user.id,
        status === 'APPROVED' ? 'APPROVE_LEAVE' : 'REJECT_LEAVE',
        'LEAVE',
        id,
        `Admin set leave request #${id} to ${status}`,
        previousStatus,
        status,
        reviewNotes || null
      );

      return res.json({ success: true, message: `Leave request ${status.toLowerCase()} successfully.` });
    } catch (error) {
      console.error('[ReviewLeave Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to update leave request.' });
    }
  },

  /**
   * Organization Full Roster Schedule View (MongoDB)
   */
  getRosterSchedule: async (req, res) => {
    try {
      const month = req.query.month || '2026-11';
      const filter = { date: { $regex: `^${month}-` }, status: { $ne: 'CANCELLED' } };
      if (req.query.podId && mongoose.Types.ObjectId.isValid(req.query.podId)) {
        filter.podId = req.query.podId;
      }
      if (req.query.brandId && mongoose.Types.ObjectId.isValid(req.query.brandId)) {
        filter.brandId = req.query.brandId;
      }

      const docs = await RosterAssignment.find(filter)
        .populate('userId', 'name email')
        .populate('podId', 'name')
        .populate('brandId', 'name code')
        .populate('processId', 'code')
        .lean();

      const schedules = docs
        .map((rs) => ({
          id: rs._id.toString(),
          date: rs.date,
          shift_type: rs.shiftType,
          status: rs.status,
          user_id: rs.userId?._id?.toString() || null,
          employee_name: rs.userId?.name || null,
          employee_email: rs.userId?.email || null,
          pod_id: rs.podId?._id?.toString() || null,
          pod_name: rs.podId?.name || null,
          brand_name: rs.brandId?.name || null,
          brand_code: rs.brandId?.code || null,
          process_code: rs.processId?.code || null
        }))
        .sort((a, b) => a.date.localeCompare(b.date));

      return res.json({ success: true, month, schedules });
    } catch (error) {
      console.error('[GetRosterSchedule Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve roster schedules.' });
    }
  },

  /**
   * View Audit Logs (MongoDB)
   */
  getAuditLogs: async (req, res) => {
    try {
      const limit = Math.min(200, parseInt(req.query.limit, 10) || 100);
      const docs = await AuditLog.find({})
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();

      const logs = docs.map((al) => ({
        id: al._id.toString(),
        user_id: al.userId?._id?.toString() || null,
        action: al.action,
        entity_type: al.entityType,
        entity_id: al.entityId || null,
        details: al.details || '',
        previous_value: al.previousValue || null,
        new_value: al.newValue || null,
        reason: al.reason || null,
        created_at: al.createdAt,
        createdAt: al.createdAt,
        user_name: al.userId?.name || null,
        user_email: al.userId?.email || null
      }));

      return res.json({ success: true, logs });
    } catch (error) {
      console.error('[GetAuditLogs Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve audit logs.' });
    }
  },

  /**
   * Delete Employee or Pod Lead Account cleanly with cascading cleanup (MongoDB)
   */
  deleteEmployee: async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Valid employee ID required.' });
      }

      const target = await User.findById(id).select('name role').lean();
      if (!target) {
        return res.status(404).json({ success: false, message: 'Employee not found.' });
      }

      if (target.role === 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Cannot delete Super Admin account.' });
      }

      await Promise.all([
        PodMembership.deleteMany({ userId: id }),
        EmployeeAssignment.deleteMany({ userId: id }),
        RosterAssignment.deleteMany({ userId: id }),
        WeeklyOff.deleteMany({ userId: id }),
        CompOff.deleteMany({ userId: id }),
        AvailabilityRestriction.deleteMany({ userId: id }),
        Pod.updateMany({ leadId: id }, { $set: { leadId: null } })
      ]);

      await User.deleteOne({ _id: id });

      await logAuditEvent(req.user.id, 'DELETE_EMPLOYEE', 'USERS', id, `Admin permanently deleted employee '${target.name}'`);

      return res.json({ success: true, message: `Employee '${target.name}' permanently deleted.` });
    } catch (error) {
      console.error('[Admin deleteEmployee Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to delete employee.' });
    }
  },

  /**
   * Delete Brand cleanly with cascading cleanup (MongoDB)
   */
  deleteBrand: async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ success: false, message: 'Valid brand ID required.' });
      }

      const brand = await Brand.findById(id).select('name').lean();
      if (!brand) {
        return res.status(404).json({ success: false, message: 'Brand not found.' });
      }

      await Promise.all([
        BrandProcess.deleteMany({ brandId: id }),
        EmployeeAssignment.deleteMany({ brandId: id }),
        RosterAssignment.deleteMany({ brandId: id }),
        CoverageGap.deleteMany({ brandId: id }),
        RosterConflict.deleteMany({ brandId: id }),
        CalendarHoliday.deleteMany({ brandId: id })
      ]);

      await Brand.deleteOne({ _id: id });

      await logAuditEvent(req.user.id, 'DELETE_BRAND', 'BRANDS', id, `Admin permanently deleted brand '${brand.name}'`);

      return res.json({ success: true, message: `Brand '${brand.name}' permanently deleted.` });
    } catch (error) {
      console.error('[Admin deleteBrand Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to delete brand.' });
    }
  },

  /**
   * Complete System Reset (Wipes all employees, pod leads, brands, assignments, and rosters)
   */
  systemReset: async (req, res) => {
    try {
      await Promise.all([
        PodMembership.deleteMany({}),
        EmployeeAssignment.deleteMany({}),
        RosterAssignment.deleteMany({}),
        CoverageGap.deleteMany({}),
        RosterConflict.deleteMany({}),
        WeeklyOff.deleteMany({}),
        CompOff.deleteMany({}),
        AvailabilityRestriction.deleteMany({}),
        LeaveRequest.deleteMany({}),
        EmployeeLeaveBalance.deleteMany({}),
        BrandProcess.deleteMany({}),
        Brand.deleteMany({}),
        User.deleteMany({ role: { $ne: 'ADMIN' } }),
        Pod.updateMany({}, { $set: { leadId: null } })
      ]);
      await logAuditEvent(req.user.id, 'SYSTEM_RESET', 'SYSTEM', '0', 'Admin performed a complete clean state reset');

      return res.json({
        success: true,
        message: 'System reset completed successfully. 0 employees, 0 pod leads. Ready for clean manual setup.'
      });
    } catch (error) {
      console.error('[Admin systemReset Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to perform system reset.' });
    }
  },

  reseedAssessment: async (req, res) => {
    try {
      await seedMongoDB();
      await logAuditEvent(req.user.id, 'SYSTEM_RESEED', 'SYSTEM', '0', 'Admin reseeded MongoDB dataset');
      return res.json({
        success: true,
        message: 'MongoDB dataset successfully reseeded.'
      });
    } catch (error) {
      console.error('[Admin reseedAssessment Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to reseed dataset.' });
    }
  }
};


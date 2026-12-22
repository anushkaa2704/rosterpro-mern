import mongoose from 'mongoose';
import {
  User,
  PodMembership,
  EmployeeAssignment,
  WeeklyOff,
  CompOff,
  LeaveRequest,
  AvailabilityRestriction
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

function isValidId(val) {
  return Boolean(val) && mongoose.Types.ObjectId.isValid(String(val));
}

async function getScopedUserIds(req, res, targetUserId = null) {
  if (req.user.role === 'ADMIN') return null;

  if (req.user.role === 'EMPLOYEE') {
    if (targetUserId && String(targetUserId) !== String(req.user.id)) {
      res.status(403).json({ success: false, message: 'Forbidden. You can only access your own availability.' });
      return false;
    }
    return [req.user.id];
  }

  if (req.user.role === 'POD_LEAD') {
    if (!isValidId(req.user.podId)) {
      res.status(403).json({ success: false, message: 'Forbidden. You are not assigned to a pod.' });
      return false;
    }

    const memberIds = await PodMembership.distinct('userId', { podId: req.user.podId });
    const allowedIds = [...new Set([req.user.id, ...memberIds.map(String)])];
    if (targetUserId && !allowedIds.includes(String(targetUserId))) {
      res.status(403).json({ success: false, message: 'Forbidden. Employee is not in your assigned pod.' });
      return false;
    }
    return allowedIds;
  }

  res.status(403).json({ success: false, message: 'Forbidden.' });
  return false;
}

async function buildAvailabilityUserFilter(req, res, podId, brandId) {
  if (podId && !isValidId(podId)) {
    res.status(400).json({ success: false, message: 'Invalid pod ID.' });
    return false;
  }
  if (brandId && !isValidId(brandId)) {
    res.status(400).json({ success: false, message: 'Invalid brand ID.' });
    return false;
  }
  if (
    podId &&
    req.user.role !== 'ADMIN' &&
    String(podId) !== String(req.user.podId)
  ) {
    res.status(403).json({ success: false, message: 'Forbidden. You can only access your assigned pod.' });
    return false;
  }

  const scopedIds = await getScopedUserIds(req, res);
  if (scopedIds === false) return false;

  let filterIds = null;
  if (podId) {
    filterIds = await PodMembership.distinct('userId', { podId });
  } else if (brandId) {
    filterIds = await EmployeeAssignment.distinct('userId', { brandId, status: 'ACTIVE' });
  }

  if (scopedIds !== null) {
    const scopedSet = new Set(scopedIds.map(String));
    filterIds = filterIds === null
      ? scopedIds
      : filterIds.filter((id) => scopedSet.has(String(id)));
  }

  const userFilter = { isActive: true, role: { $in: ['EMPLOYEE', 'POD_LEAD'] } };
  if (filterIds !== null) userFilter._id = { $in: filterIds };
  return userFilter;
}

function resolveStatusForUserDate(date, { leaves, compOffs, weeklyOffs, restrictions }) {
  const dow = new Date(date).getDay();

  const approvedLeave = leaves.find(
    (l) => l.status === 'APPROVED' && l.startDate <= date && l.endDate >= date
  );
  if (approvedLeave) return { status: 'APPROVED_LEAVE', reason: `Approved ${approvedLeave.leaveType} leave`, detail: approvedLeave };

  const approvedComp = compOffs.find((c) => c.requestedDate === date);
  if (approvedComp) return { status: 'COMP_OFF', reason: 'Approved Comp-Off', detail: approvedComp };

  const wo = weeklyOffs.find(
    (w) =>
      w.isActive &&
      (!w.effectiveFrom || w.effectiveFrom <= date) &&
      (!w.effectiveTo || w.effectiveTo >= date) &&
      w.dayOfWeek === dow
  );
  if (wo) return { status: 'WEEKLY_OFF', reason: `Weekly off (${wo.dayName || 'Scheduled'})`, detail: wo };

  const restriction = restrictions.find(
    (r) => r.isActive && r.startDate <= date && (r.endDate || r.startDate) >= date
  );
  if (restriction) return { status: 'RESTRICTED', reason: restriction.description, detail: restriction };

  const pendingLeave = leaves.find(
    (l) => l.status === 'PENDING' && l.startDate <= date && l.endDate >= date
  );
  if (pendingLeave) return { status: 'PENDING_LEAVE', reason: `Pending ${pendingLeave.leaveType} leave`, detail: pendingLeave };

  return { status: 'AVAILABLE', reason: 'Available for shift', detail: null };
}

async function fetchUserData(userIds, startDate, endDate) {
  if (!userIds.length) {
    return { leaves: [], compOffs: [], weeklyOffs: [], restrictions: [] };
  }
  const [leaves, compOffs, weeklyOffs, restrictions] = await Promise.all([
    LeaveRequest.find({
      userId: { $in: userIds },
      status: { $in: ['APPROVED', 'PENDING'] },
      startDate: { $lte: endDate },
      endDate: { $gte: startDate }
    }).lean(),
    CompOff.find({
      userId: { $in: userIds },
      entryType: 'USAGE',
      status: 'APPROVED',
      requestedDate: { $gte: startDate, $lte: endDate }
    }).lean(),
    WeeklyOff.find({ userId: { $in: userIds }, isActive: true }).lean(),
    AvailabilityRestriction.find({ userId: { $in: userIds }, isActive: true }).lean()
  ]);
  return { leaves, compOffs, weeklyOffs, restrictions };
}

export const availabilityController = {
  getDateAvailability: async (req, res) => {
    try {
      const date = (req.query.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const { podId, brandId } = req.query;

      const userFilter = await buildAvailabilityUserFilter(req, res, podId, brandId);
      if (userFilter === false) return;

      const users = await User.find(userFilter).select('name employeeId email status').sort({ name: 1 }).lean();
      const userIds = users.map((u) => u._id);
      const data = await fetchUserData(userIds, date, date);

      const results = users.map((u) => {
        const uid = u._id.toString();
        const resolved = resolveStatusForUserDate(date, {
          leaves: data.leaves.filter((x) => x.userId.toString() === uid),
          compOffs: data.compOffs.filter((x) => x.userId.toString() === uid),
          weeklyOffs: data.weeklyOffs.filter((x) => x.userId.toString() === uid),
          restrictions: data.restrictions.filter((x) => x.userId.toString() === uid)
        });
        return {
          user_id: uid,
          name: u.name,
          employee_id: u.employeeId || null,
          email: u.email,
          ...resolved
        };
      });

      return res.json({ success: true, date, employees: results });
    } catch (error) {
      console.error('[availabilityController.getDateAvailability Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve date availability.' });
    }
  },

  getEmployeeMonthAvailability: async (req, res) => {
    try {
      const { userId } = req.params;
      if (!isValidId(userId)) return res.status(400).json({ success: false, message: 'Invalid user ID.' });
      const scopedIds = await getScopedUserIds(req, res, userId);
      if (scopedIds === false) return;

      const year = parseInt(req.query.year, 10) || new Date().getFullYear();
      const month = parseInt(req.query.month, 10) || new Date().getMonth() + 1;
      const monthStr = `${year}-${String(month).padStart(2, '0')}`;
      const daysInMonth = new Date(year, month, 0).getDate();
      const startDate = `${monthStr}-01`;
      const endDate = `${monthStr}-${String(daysInMonth).padStart(2, '0')}`;

      const data = await fetchUserData([userId], startDate, endDate);
      const days = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const date = `${monthStr}-${String(d).padStart(2, '0')}`;
        days.push({ date, ...resolveStatusForUserDate(date, data) });
      }

      return res.json({ success: true, userId, year, month, days });
    } catch (error) {
      console.error('[availabilityController.getEmployeeMonthAvailability Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve employee monthly availability.' });
    }
  },

  getAvailabilityMatrix: async (req, res) => {
    try {
      const year = parseInt(req.query.year, 10) || new Date().getFullYear();
      const month = parseInt(req.query.month, 10) || new Date().getMonth() + 1;
      const monthStr = `${year}-${String(month).padStart(2, '0')}`;
      const daysInMonth = new Date(year, month, 0).getDate();
      const startDate = `${monthStr}-01`;
      const endDate = `${monthStr}-${String(daysInMonth).padStart(2, '0')}`;

      const userFilter = await buildAvailabilityUserFilter(
        req,
        res,
        req.query.podId,
        req.query.brandId
      );
      if (userFilter === false) return;

      const users = await User.find(userFilter).select('name employeeId').sort({ name: 1 }).lean();
      const userIds = users.map((u) => u._id);
      const data = await fetchUserData(userIds, startDate, endDate);

      const dates = Array.from({ length: daysInMonth }, (_, i) => `${monthStr}-${String(i + 1).padStart(2, '0')}`);
      const matrix = users.map((u) => {
        const uid = u._id.toString();
        const uLeaves = data.leaves.filter((x) => x.userId.toString() === uid);
        const uComps = data.compOffs.filter((x) => x.userId.toString() === uid);
        const uWos = data.weeklyOffs.filter((x) => x.userId.toString() === uid);
        const uRest = data.restrictions.filter((x) => x.userId.toString() === uid);

        const statuses = {};
        for (const date of dates) {
          statuses[date] = resolveStatusForUserDate(date, {
            leaves: uLeaves,
            compOffs: uComps,
            weeklyOffs: uWos,
            restrictions: uRest
          });
        }
        return { userId: uid, name: u.name, employeeId: u.employeeId || null, statuses };
      });

      return res.json({ success: true, year, month, dates, matrix });
    } catch (error) {
      console.error('[availabilityController.getAvailabilityMatrix Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve availability matrix.' });
    }
  },

  previewCoverageImpact: async (req, res) => {
    try {
      const { userId, startDate, endDate } = req.body;
      if (!isValidId(userId) || !startDate) {
        return res.status(400).json({ success: false, message: 'userId and startDate are required.' });
      }
      const scopedIds = await getScopedUserIds(req, res, userId);
      if (scopedIds === false) return;
      const assignments = await EmployeeAssignment.find({ userId, status: 'ACTIVE' })
        .populate('brandId', 'name code')
        .populate('processId', 'name code')
        .lean();

      return res.json({
        success: true,
        userId,
        startDate,
        endDate: endDate || startDate,
        affectedAssignments: assignments.map((a) => ({
          brandId: a.brandId?._id?.toString(),
          brandName: a.brandId?.name,
          processId: a.processId?._id?.toString(),
          processName: a.processId?.name
        })),
        impactLevel: assignments.length > 0 ? 'MODERATE' : 'LOW'
      });
    } catch (error) {
      console.error('[availabilityController.previewCoverageImpact Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to preview coverage impact.' });
    }
  },

  checkConflicts: async (req, res) => {
    try {
      const { userId, date } = req.query;
      if (!isValidId(userId) || !date) {
        return res.status(400).json({ success: false, message: 'userId and date are required.' });
      }
      const scopedIds = await getScopedUserIds(req, res, userId);
      if (scopedIds === false) return;
      const data = await fetchUserData([userId], date, date);
      const resolved = resolveStatusForUserDate(date, data);
      return res.json({
        success: true,
        hasConflict: resolved.status !== 'AVAILABLE',
        ...resolved
      });
    } catch (error) {
      console.error('[availabilityController.checkConflicts Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to check conflicts.' });
    }
  },

  getRestrictions: async (req, res) => {
    try {
      const filter = { isActive: true };
      const requestedUserId = req.query.userId || null;
      if (requestedUserId && !isValidId(requestedUserId)) {
        return res.status(400).json({ success: false, message: 'Invalid user ID.' });
      }
      const scopedIds = await getScopedUserIds(req, res, requestedUserId);
      if (scopedIds === false) return;
      if (requestedUserId) {
        filter.userId = requestedUserId;
      } else if (scopedIds !== null) {
        filter.userId = { $in: scopedIds };
      }
      const docs = await AvailabilityRestriction.find(filter).sort({ startDate: 1 }).lean();
      return res.json({
        success: true,
        restrictions: docs.map((r) => ({
          id: r._id.toString(),
          user_id: r.userId.toString(),
          restriction_type: r.restrictionType,
          start_date: r.startDate,
          end_date: r.endDate,
          start_time: r.startTime,
          end_time: r.endTime,
          description: r.description,
          is_active: Boolean(r.isActive),
          created_at: r.createdAt
        }))
      });
    } catch (error) {
      console.error('[availabilityController.getRestrictions Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve restrictions.' });
    }
  },

  createRestriction: async (req, res) => {
    try {
      const userId = isValidId(req.body.userId || req.body.user_id) ? (req.body.userId || req.body.user_id) : req.user.id;
      const restrictionType = req.body.restriction_type || req.body.restrictionType || 'UNAVAILABLE_DATE';
      const startDate = req.body.start_date || req.body.startDate;
      const endDate = req.body.end_date || req.body.endDate || startDate;
      const description = (req.body.description || '').trim();
      if (!startDate || !description) {
        return res.status(400).json({ success: false, message: 'start_date and description are required.' });
      }

      const created = await AvailabilityRestriction.create({
        userId,
        restrictionType,
        startDate: startDate.slice(0, 10),
        endDate: endDate.slice(0, 10),
        startTime: req.body.start_time || req.body.startTime || null,
        endTime: req.body.end_time || req.body.endTime || null,
        description,
        isActive: true
      });

      await logAuditEvent(req.user.id, 'CREATE_RESTRICTION', 'AVAILABILITY_RESTRICTION', created._id.toString(), `Created restriction (${restrictionType}) on ${startDate}`);
      return res.status(201).json({ success: true, message: 'Restriction created.', id: created._id.toString() });
    } catch (error) {
      console.error('[availabilityController.createRestriction Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to create restriction.' });
    }
  },

  deleteRestriction: async (req, res) => {
    try {
      const { id } = req.params;
      if (!isValidId(id)) return res.status(400).json({ success: false, message: 'Invalid restriction ID.' });
      const deleted = await AvailabilityRestriction.findByIdAndDelete(id);
      if (!deleted) return res.status(404).json({ success: false, message: 'Restriction not found.' });

      await logAuditEvent(req.user.id, 'DELETE_RESTRICTION', 'AVAILABILITY_RESTRICTION', id, `Deleted restriction #${id}`);
      return res.json({ success: true, message: 'Restriction removed.' });
    } catch (error) {
      console.error('[availabilityController.deleteRestriction Error]', error);
      return res.status(500).json({ success: false, message: 'Failed to delete restriction.' });
    }
  }
};

import mongoose from 'mongoose';
import {
  User,
  Pod,
  PodMembership,
  Brand,
  Process,
  LeaveRequest,
  Roster,
  RosterVersion,
  RosterAssignment,
  CoverageGap,
  RosterConflict
} from '../../models/index.js';

export const analyticsService = {
  /**
   * Get Live Operational Dashboard KPIs from MongoDB
   */
  getOperationalKPIs: async ({ role = 'ADMIN', podId = null } = {}) => {
    try {
      const validPodId =
        podId && mongoose.Types.ObjectId.isValid(String(podId)) ? String(podId) : null;

      let empFilter = {
        role: { $ne: 'ADMIN' },
        $or: [{ status: 'ACTIVE' }, { isActive: true }]
      };
      let podFilter = {};
      let leavesFilter = { status: { $in: ['PENDING', 'RECOMMENDED'] } };
      let podMemberIds = null;

      if (role === 'POD_LEAD' && validPodId) {
        podFilter = { _id: validPodId };
        podMemberIds = await PodMembership.distinct('userId', { podId: validPodId });
        empFilter = {
          _id: { $in: podMemberIds },
          $or: [{ status: 'ACTIVE' }, { isActive: true }]
        };
        leavesFilter = {
          userId: { $in: podMemberIds },
          status: { $in: ['PENDING', 'RECOMMENDED'] }
        };
      }

      const [
        activeEmployees,
        totalPods,
        totalBrands,
        totalProcesses,
        pendingLeaves,
        publishedRosters,
        latestRoster
      ] = await Promise.all([
        User.countDocuments(empFilter),
        Pod.countDocuments(podFilter),
        Brand.countDocuments({ status: 'ACTIVE' }),
        Process.countDocuments({ status: 'ACTIVE' }),
        LeaveRequest.countDocuments(leavesFilter),
        Roster.countDocuments({ status: 'PUBLISHED' }),
        Roster.findOne({}).sort({ month: -1, createdAt: -1 }).lean()
      ]);

      let coveragePercentage = 0;
      let openCriticalConflicts = 0;
      let totalGapsCount = 0;

      if (latestRoster) {
        const latestVersion = await RosterVersion.findOne({
          rosterId: latestRoster._id,
          versionNumber: latestRoster.currentVersion
        }).lean();

        if (latestVersion) {
          const summary = latestVersion.summaryJson || {};
          coveragePercentage = summary.coveragePercentage || summary.overallCoveragePercent || 0;

          const confFilter = {
            rosterVersionId: latestVersion._id,
            severity: 'CRITICAL',
            $or: [{ status: 'OPEN' }, { status: null }]
          };
          if (role === 'POD_LEAD' && podMemberIds) {
            confFilter.userId = { $in: podMemberIds };
          }

          [openCriticalConflicts, totalGapsCount] = await Promise.all([
            RosterConflict.countDocuments(confFilter),
            CoverageGap.countDocuments({ rosterVersionId: latestVersion._id })
          ]);
        }
      }

      return {
        activeEmployees,
        totalPods,
        totalBrands,
        totalProcesses,
        publishedRosters,
        coveragePercentage: Math.round(coveragePercentage * 10) / 10,
        openCriticalConflicts,
        totalGapsCount,
        pendingLeaves,
        activeRosterMonth: latestRoster?.month || 'N/A'
      };
    } catch (err) {
      console.error('[analyticsService.getOperationalKPIs Error]', err);
      return {
        activeEmployees: 0,
        totalPods: 0,
        totalBrands: 0,
        totalProcesses: 0,
        publishedRosters: 0,
        coveragePercentage: 0,
        openCriticalConflicts: 0,
        totalGapsCount: 0,
        pendingLeaves: 0,
        activeRosterMonth: 'N/A'
      };
    }
  },

  /**
   * Detailed Visual Analytics & Workforce Insights from MongoDB
   */
  getRosterAnalytics: async ({ rosterId = null, versionId = null, podId = null } = {}) => {
    try {
      let targetVersionId =
        versionId && mongoose.Types.ObjectId.isValid(String(versionId)) ? String(versionId) : null;
      let targetRosterId =
        rosterId && mongoose.Types.ObjectId.isValid(String(rosterId)) ? String(rosterId) : null;

      if (!targetVersionId) {
        const vDoc = targetRosterId
          ? await RosterVersion.findOne({ rosterId: targetRosterId })
              .sort({ versionNumber: -1 })
              .lean()
          : await RosterVersion.findOne({}).sort({ createdAt: -1 }).lean();

        if (vDoc) {
          targetVersionId = vDoc._id.toString();
          targetRosterId = vDoc.rosterId.toString();
        }
      }

      if (!targetVersionId) {
        return {
          hasData: false,
          message: 'No roster versions available for analytics.'
        };
      }

      const validPodId =
        podId && mongoose.Types.ObjectId.isValid(String(podId)) ? String(podId) : null;

      const [
        podDocs,
        memberCounts,
        brandDocs,
        processDocs,
        assignments,
        gaps,
        criticalCount,
        warningCount,
        allRosters,
        allVersions
      ] = await Promise.all([
        Pod.find({}).lean(),
        PodMembership.aggregate([{ $group: { _id: '$podId', users: { $addToSet: '$userId' } } }]),
        Brand.find({}).lean(),
        Process.find({}).lean(),
        RosterAssignment.find({ rosterVersionId: targetVersionId, status: { $ne: 'CANCELLED' } }).lean(),
        CoverageGap.find({ rosterVersionId: targetVersionId }).lean(),
        RosterConflict.countDocuments({ rosterVersionId: targetVersionId, severity: 'CRITICAL' }),
        RosterConflict.countDocuments({ rosterVersionId: targetVersionId, severity: 'WARNING' }),
        Roster.find({}).sort({ month: 1 }).lean(),
        RosterVersion.find({}).select('rosterId versionNumber summaryJson').lean()
      ]);

      // 1. Workforce Distribution by Pod
      const podCountMap = new Map(memberCounts.map((c) => [c._id.toString(), c.users.length]));
      const workforceDistribution = podDocs
        .map((p) => ({
          podId: p._id.toString(),
          podName: p.name,
          podCode: p.code,
          memberCount: podCountMap.get(p._id.toString()) || 0
        }))
        .sort((a, b) => b.memberCount - a.memberCount);

      // 2. Brand Coverage
      const assignedByBrand = new Map();
      const assignedByProcess = new Map();
      const userDates = new Map();
      for (const a of assignments) {
        const bKey = a.brandId.toString();
        const pKey = a.processId.toString();
        const uKey = a.userId.toString();
        assignedByBrand.set(bKey, (assignedByBrand.get(bKey) || 0) + 1);
        assignedByProcess.set(pKey, (assignedByProcess.get(pKey) || 0) + 1);
        const list = userDates.get(uKey) || [];
        list.push(a.date);
        userDates.set(uKey, list);
      }

      const shortageByBrand = new Map();
      for (const g of gaps) {
        const bKey = g.brandId.toString();
        shortageByBrand.set(bKey, (shortageByBrand.get(bKey) || 0) + (g.requiredStaffing || 0));
      }

      const brandCoverage = brandDocs
        .map((b) => {
          const bKey = b._id.toString();
          const assigned = assignedByBrand.get(bKey) || 0;
          const required = Math.max(assigned, assigned + (shortageByBrand.get(bKey) || 0));
          const coveragePercent = required > 0 ? Math.min(100, Math.round((assigned / required) * 100)) : 100;
          return {
            brandId: bKey,
            brandName: b.name,
            brandCode: b.code,
            assigned,
            required,
            coveragePercent
          };
        })
        .sort((a, b) => b.assigned - a.assigned);

      // 3. Process Coverage
      const processCoverage = processDocs
        .map((pr) => ({
          processId: pr._id.toString(),
          processName: pr.name,
          processCode: pr.code,
          assigned: assignedByProcess.get(pr._id.toString()) || 0
        }))
        .sort((a, b) => b.assigned - a.assigned);

      // 4. Employee Workload Distribution
      const empFilter = { role: 'EMPLOYEE', $or: [{ status: 'ACTIVE' }, { isActive: true }] };
      if (validPodId) {
        const podMemberIds = await PodMembership.distinct('userId', { podId: validPodId });
        empFilter._id = { $in: podMemberIds };
      }
      const employeeDocs = await User.find(empFilter).lean();
      const empMemberships = employeeDocs.length
        ? await PodMembership.find({ userId: { $in: employeeDocs.map((e) => e._id) } })
            .populate('podId', 'name')
            .lean()
        : [];
      const empPodMap = new Map(empMemberships.map((m) => [m.userId.toString(), m.podId?.name || null]));

      const employeeWorkloads = employeeDocs
        .map((u) => {
          const uKey = u._id.toString();
          const dates = userDates.get(uKey) || [];
          let weekendDays = 0;
          for (const d of dates) {
            const dow = new Date(d).getDay();
            if (dow === 0 || dow === 6) weekendDays++;
          }
          return {
            userId: uKey,
            name: u.name,
            employeeId: u.employeeId || null,
            podName: empPodMap.get(uKey) || 'Unassigned',
            workingDays: dates.length,
            weekendDays
          };
        })
        .sort((a, b) => b.workingDays - a.workingDays);

      const workingDaysList = employeeWorkloads.map((w) => w.workingDays);
      const avgWorkload = workingDaysList.length
        ? Math.round((workingDaysList.reduce((a, b) => a + b, 0) / workingDaysList.length) * 10) / 10
        : 0;

      const highWorkloadEmployees = employeeWorkloads.filter((w) => w.workingDays >= 24);
      const lowWorkloadEmployees = employeeWorkloads.filter((w) => w.workingDays > 0 && w.workingDays <= 14);

      const buckets = {
        '0-10 Days': 0,
        '11-15 Days': 0,
        '16-20 Days': 0,
        '21-25 Days': 0,
        '26+ Days': 0
      };
      employeeWorkloads.forEach((w) => {
        if (w.workingDays <= 10) buckets['0-10 Days']++;
        else if (w.workingDays <= 15) buckets['11-15 Days']++;
        else if (w.workingDays <= 20) buckets['16-20 Days']++;
        else if (w.workingDays <= 25) buckets['21-25 Days']++;
        else buckets['26+ Days']++;
      });
      const workloadHistogram = Object.entries(buckets).map(([range, count]) => ({ range, count }));

      // 5. Monthly Trends
      const versionMap = new Map(
        allVersions.map((v) => [`${v.rosterId.toString()}_${v.versionNumber}`, v.summaryJson || {}])
      );
      const monthlyTrends = allRosters.map((r) => {
        const sum = versionMap.get(`${r._id.toString()}_${r.currentVersion}`) || {};
        return {
          month: r.month,
          coveragePercent: sum.coveragePercentage || sum.overallCoveragePercent || 0,
          totalAssigned: sum.totalAssignedSlots || 0,
          hardViolations: sum.hardViolationCount || 0,
          warnings: sum.warningCount || 0,
          status: r.status
        };
      });

      return {
        hasData: true,
        rosterId: targetRosterId,
        versionId: targetVersionId,
        avgWorkload,
        workforceDistribution,
        brandCoverage,
        processCoverage,
        employeeWorkloads,
        highWorkloadEmployees,
        lowWorkloadEmployees,
        workloadHistogram,
        rosterHealth: {
          assigned: assignments.length,
          gaps: gaps.length,
          critical: criticalCount,
          warnings: warningCount
        },
        monthlyTrends
      };
    } catch (err) {
      console.error('[analyticsService.getRosterAnalytics Error]', err);
      return {
        hasData: false,
        error: err.message
      };
    }
  }
};

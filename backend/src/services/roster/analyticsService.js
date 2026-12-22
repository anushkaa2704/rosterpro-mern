import { query } from '../../database/db.js';

export const analyticsService = {
  /**
   * Get Live Operational Dashboard KPIs
   */
  getOperationalKPIs: ({ role = 'ADMIN', podId = null } = {}) => {
    try {
      // 1. Core headcount & catalog counts (Includes all operational specialists and pod leads)
      let empSql = "SELECT COUNT(*) as count FROM users WHERE role_id != 1 AND (status = 'ACTIVE' OR is_active = 1)";
      let podSql = "SELECT COUNT(*) as count FROM pods";
      let brandSql = "SELECT COUNT(*) as count FROM brands WHERE status = 'ACTIVE'";
      let procSql = "SELECT COUNT(*) as count FROM processes WHERE status = 'ACTIVE'";
      let leavesSql = "SELECT COUNT(*) as count FROM leave_requests WHERE status IN ('PENDING', 'RECOMMENDED')";

      if (role === 'POD_LEAD' && podId) {
        podSql = `SELECT COUNT(*) as count FROM pods WHERE id = ${parseInt(podId, 10)}`;
        empSql = `
          SELECT COUNT(DISTINCT u.id) as count 
          FROM users u 
          JOIN pod_memberships pm ON u.id = pm.user_id 
          WHERE pm.pod_id = ${parseInt(podId, 10)} AND (u.status = 'ACTIVE' OR u.is_active = 1)
        `;
        leavesSql = `
          SELECT COUNT(DISTINCT lr.id) as count 
          FROM leave_requests lr
          JOIN pod_memberships pm ON lr.user_id = pm.user_id
          WHERE pm.pod_id = ${parseInt(podId, 10)} AND lr.status IN ('PENDING', 'RECOMMENDED')
        `;
      }

      const activeEmployees = query.get(empSql)?.count || 0;
      const totalPods = query.get(podSql)?.count || 0;
      const totalBrands = query.get(brandSql)?.count || 0;
      const totalProcesses = query.get(procSql)?.count || 0;
      const pendingLeaves = query.get(leavesSql)?.count || 0;

      // 2. Published Monthly Rosters Count
      const publishedRosters = query.get("SELECT COUNT(*) as count FROM rosters WHERE status = 'PUBLISHED'")?.count || 0;

      // 3. Roster Coverage and Conflicts from latest active or published roster
      let latestRoster = query.get(`
        SELECT r.id, r.month, r.current_version, rv.id as version_id, rv.summary_json
        FROM rosters r
        JOIN roster_versions rv ON r.id = rv.roster_id AND r.current_version = rv.version_number
        ORDER BY r.month DESC, r.id DESC LIMIT 1
      `);

      let coveragePercentage = 0;
      let openCriticalConflicts = 0;
      let totalGapsCount = 0;

      if (latestRoster) {
        const summary = typeof latestRoster.summary_json === 'string'
          ? JSON.parse(latestRoster.summary_json || '{}')
          : (latestRoster.summary_json || {});
        coveragePercentage = summary.coveragePercentage || summary.overallCoveragePercent || 0;

        let confSql = `
          SELECT COUNT(*) as count FROM roster_conflicts 
          WHERE roster_version_id = ? AND severity = 'CRITICAL' AND (status = 'OPEN' OR status IS NULL)
        `;
        let gapSql = `SELECT COUNT(*) as count FROM roster_coverage_gaps WHERE roster_version_id = ?`;

        if (role === 'POD_LEAD' && podId) {
          confSql = `
            SELECT COUNT(DISTINCT rc.id) as count 
            FROM roster_conflicts rc
            JOIN pod_memberships pm ON rc.user_id = pm.user_id
            WHERE rc.roster_version_id = ? AND pm.pod_id = ${parseInt(podId, 10)} 
              AND rc.severity = 'CRITICAL' AND (rc.status = 'OPEN' OR rc.status IS NULL)
          `;
        }

        openCriticalConflicts = query.get(confSql, [latestRoster.version_id])?.count || 0;
        totalGapsCount = query.get(gapSql, [latestRoster.version_id])?.count || 0;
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
   * Detailed Visual Analytics & Workforce Insights
   */
  getRosterAnalytics: ({ rosterId = null, versionId = null, podId = null } = {}) => {
    try {
      // Resolve target version
      let targetVersionId = versionId;
      let targetRosterId = rosterId;

      if (!targetVersionId) {
        let vRow;
        if (targetRosterId) {
          vRow = query.get(`
            SELECT rv.id, rv.roster_id FROM roster_versions rv 
            WHERE rv.roster_id = ? ORDER BY rv.version_number DESC LIMIT 1
          `, [targetRosterId]);
        } else {
          vRow = query.get(`
            SELECT rv.id, rv.roster_id FROM roster_versions rv 
            ORDER BY rv.id DESC LIMIT 1
          `);
        }
        if (vRow) {
          targetVersionId = vRow.id;
          targetRosterId = vRow.roster_id;
        }
      }

      if (!targetVersionId) {
        return {
          hasData: false,
          message: 'No roster versions available for analytics.'
        };
      }

      // 1. Workforce Distribution by Pod
      const workforceDistribution = query.all(`
        SELECT 
          p.id as podId, 
          p.name as podName, 
          p.code as podCode, 
          COUNT(DISTINCT pm.user_id) as memberCount
        FROM pods p
        LEFT JOIN pod_memberships pm ON p.id = pm.pod_id
        GROUP BY p.id
        ORDER BY memberCount DESC
      `);

      // 2. Brand Coverage: Required vs Assigned
      const brandCoverage = query.all(`
        SELECT 
          b.id as brandId,
          b.name as brandName,
          b.code as brandCode,
          COUNT(ra.id) as assignedCount,
          COALESCE(SUM(g.required_staffing), 0) + COUNT(ra.id) as estimatedRequired
        FROM brands b
        LEFT JOIN roster_assignments ra ON b.id = ra.brand_id AND ra.roster_version_id = ? AND ra.status != 'CANCELLED'
        LEFT JOIN roster_coverage_gaps g ON b.id = g.brand_id AND g.roster_version_id = ?
        GROUP BY b.id
        ORDER BY assignedCount DESC
      `, [targetVersionId, targetVersionId]).map(b => {
        const required = Math.max(b.assignedCount, b.estimatedRequired);
        const coverage = required > 0 ? Math.round((b.assignedCount / required) * 100) : 100;
        return {
          brandId: b.brandId,
          brandName: b.brandName,
          brandCode: b.brandCode,
          assigned: b.assignedCount,
          required,
          coveragePercent: Math.min(100, coverage)
        };
      });

      // 3. Process Coverage across CS, ACC, Retention, NDR
      const processCoverage = query.all(`
        SELECT 
          pr.id as processId,
          pr.name as processName,
          pr.code as processCode,
          COUNT(ra.id) as assignedCount
        FROM processes pr
        LEFT JOIN roster_assignments ra ON pr.id = ra.process_id AND ra.roster_version_id = ? AND ra.status != 'CANCELLED'
        GROUP BY pr.id
        ORDER BY assignedCount DESC
      `, [targetVersionId]).map(p => {
        return {
          processId: p.processId,
          processName: p.processName,
          processCode: p.processCode,
          assigned: p.assignedCount
        };
      });

      // 4. Employee Workload Distribution
      let empWorkloadSql = `
        SELECT 
          u.id as userId,
          u.name,
          u.employee_id as employeeId,
          p.name as podName,
          COUNT(ra.id) as workingDays,
          SUM(CASE WHEN strftime('%w', ra.date) IN ('0', '6') THEN 1 ELSE 0 END) as weekendDays
        FROM users u
        LEFT JOIN pod_memberships pm ON u.id = pm.user_id
        LEFT JOIN pods p ON pm.pod_id = p.id
        LEFT JOIN roster_assignments ra ON u.id = ra.user_id AND ra.roster_version_id = ? AND ra.status != 'CANCELLED'
        WHERE u.role_id = 3 AND (u.status = 'ACTIVE' OR u.is_active = 1)
      `;
      const empParams = [targetVersionId];
      if (podId) {
        empWorkloadSql += ` AND pm.pod_id = ?`;
        empParams.push(parseInt(podId, 10));
      }
      empWorkloadSql += ` GROUP BY u.id ORDER BY workingDays DESC`;

      const employeeWorkloads = query.all(empWorkloadSql, empParams);

      const workingDaysList = employeeWorkloads.map(w => w.workingDays);
      const avgWorkload = workingDaysList.length > 0 
        ? Math.round((workingDaysList.reduce((a, b) => a + b, 0) / workingDaysList.length) * 10) / 10 
        : 0;

      // Classify Workload Outliers
      const highWorkloadEmployees = employeeWorkloads.filter(w => w.workingDays >= 24);
      const lowWorkloadEmployees = employeeWorkloads.filter(w => w.workingDays > 0 && w.workingDays <= 14);

      // Workload Buckets for Histogram
      const buckets = {
        '0-10 Days': 0,
        '11-15 Days': 0,
        '16-20 Days': 0,
        '21-25 Days': 0,
        '26+ Days': 0
      };
      employeeWorkloads.forEach(w => {
        if (w.workingDays <= 10) buckets['0-10 Days']++;
        else if (w.workingDays <= 15) buckets['11-15 Days']++;
        else if (w.workingDays <= 20) buckets['16-20 Days']++;
        else if (w.workingDays <= 25) buckets['21-25 Days']++;
        else buckets['26+ Days']++;
      });
      const workloadHistogram = Object.entries(buckets).map(([range, count]) => ({ range, count }));

      // 5. Roster Health Breakdown
      const healthData = query.get(`
        SELECT 
          (SELECT COUNT(*) FROM roster_assignments WHERE roster_version_id = ?) as totalAssigned,
          (SELECT COUNT(*) FROM roster_coverage_gaps WHERE roster_version_id = ?) as totalGaps,
          (SELECT COUNT(*) FROM roster_conflicts WHERE roster_version_id = ? AND severity = 'CRITICAL') as criticalConflicts,
          (SELECT COUNT(*) FROM roster_conflicts WHERE roster_version_id = ? AND severity = 'WARNING') as warningsCount
      `, [targetVersionId, targetVersionId, targetVersionId, targetVersionId]);

      // 6. Monthly Trends (across all stored rosters)
      const monthlyTrends = query.all(`
        SELECT 
          r.id,
          r.month,
          r.year,
          r.status,
          rv.version_number,
          rv.summary_json
        FROM rosters r
        JOIN roster_versions rv ON r.id = rv.roster_id AND r.current_version = rv.version_number
        ORDER BY r.month ASC
      `).map(m => {
        const sum = typeof m.summary_json === 'string' ? JSON.parse(m.summary_json || '{}') : (m.summary_json || {});
        return {
          month: m.month,
          coveragePercent: sum.coveragePercentage || sum.overallCoveragePercent || 0,
          totalAssigned: sum.totalAssignedSlots || 0,
          hardViolations: sum.hardViolationCount || 0,
          warnings: sum.warningCount || 0,
          status: m.status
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
          assigned: healthData?.totalAssigned || 0,
          gaps: healthData?.totalGaps || 0,
          critical: healthData?.criticalConflicts || 0,
          warnings: healthData?.warningsCount || 0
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

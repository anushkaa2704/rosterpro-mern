export const coverageAnalysisService = {
  /**
   * Analyze coverage, identify gaps, and calculate executive summary metrics
   */
  analyzeCoverage: ({
    requirements,
    assignments,
    brandProcesses,
    employees
  }) => {
    // Map assignments by `brandId_processId_date`
    const assignmentCountMap = new Map();
    const assignedUsersMap = new Map();

    assignments.forEach(a => {
      const key = `${a.brand_id}_${a.process_id}_${a.date}`;
      const curCount = assignmentCountMap.get(key) || 0;
      assignmentCountMap.set(key, curCount + 1);

      const usersList = assignedUsersMap.get(key) || [];
      usersList.push(a.user_id);
      assignedUsersMap.set(key, usersList);
    });

    const gaps = [];
    let totalRequiredSlots = 0;
    let totalAssignedSlots = assignments.length;
    let openCombinationsCount = 0;
    let fullyCoveredCombinationsCount = 0;

    // Track dates status
    const dateCoverageMap = new Map(); // date -> { totalRequired, totalAssigned, hasDeficit }

    requirements.forEach(req => {
      if (!req.isOpen) return; // Closed days don't have staffing requirements

      openCombinationsCount++;
      const reqStaff = req.requiredStaffing || 1;
      totalRequiredSlots += reqStaff;

      const key = `${req.brandId}_${req.processId}_${req.date}`;
      const actualStaff = assignmentCountMap.get(key) || 0;

      // Update date coverage
      const dateStat = dateCoverageMap.get(req.date) || { required: 0, assigned: 0, hasDeficit: false };
      dateStat.required += reqStaff;
      dateStat.assigned += actualStaff;

      if (actualStaff < reqStaff) {
        const shortage = reqStaff - actualStaff;
        dateStat.hasDeficit = true;

        let recommendation = 'Review employee brand-process assignments or adjust weekly off schedule.';
        if (actualStaff === 0) {
          recommendation = `CRITICAL: Assign at least ${reqStaff} qualified specialist(s) to ${req.brandName} - ${req.processName}.`;
        } else {
          recommendation = `Shortage of ${shortage} specialist(s). Consider cross-pod shared support or overtime standby.`;
        }

        gaps.push({
          date: req.date,
          dayOfWeek: req.dayOfWeek,
          dayName: req.dayName,
          brandId: req.brandId,
          brandName: req.brandName,
          processId: req.processId,
          processName: req.processName,
          requiredStaffing: reqStaff,
          assignedStaffing: actualStaff,
          shortage,
          reason: `Available eligible capacity (${actualStaff}) is below configured minimum staffing (${reqStaff}).`,
          recommendation
        });
      } else {
        fullyCoveredCombinationsCount++;
      }

      dateCoverageMap.set(req.date, dateStat);
    });

    let fullyCoveredDays = 0;
    let totalOperatingDays = dateCoverageMap.size;
    dateCoverageMap.forEach(d => {
      if (!d.hasDeficit && d.required > 0) {
        fullyCoveredDays++;
      }
    });

    // Employee Workload Distribution
    const empWorkload = new Map();
    employees.forEach(emp => {
      empWorkload.set(emp.id, {
        userId: emp.id,
        name: emp.name,
        employeeId: emp.employee_id,
        podName: emp.pod_name || 'Unassigned',
        totalDays: 0,
        weekendDays: 0,
        brandsCovered: new Set()
      });
    });

    assignments.forEach(a => {
      const stat = empWorkload.get(a.user_id);
      if (stat) {
        stat.totalDays++;
        const dateObj = new Date(a.date);
        if (dateObj.getDay() === 0 || dateObj.getDay() === 6) {
          stat.weekendDays++;
        }
        stat.brandsCovered.add(a.brand_id);
      }
    });

    const workloadDistribution = Array.from(empWorkload.values()).map(w => ({
      ...w,
      brandsCount: w.brandsCovered.size,
      brandsCovered: Array.from(w.brandsCovered)
    }));

    const totalShortage = gaps.reduce((acc, g) => acc + g.shortage, 0);
    const coveragePercentage = totalRequiredSlots > 0 
      ? Math.min(100, Math.round((totalAssignedSlots / totalRequiredSlots) * 1000) / 10) 
      : 100.0;

    return {
      gaps,
      summary: {
        totalRequiredSlots,
        totalAssignedSlots,
        totalShortage,
        coveragePercentage,
        totalOperatingDays,
        fullyCoveredDays,
        openCombinationsCount,
        fullyCoveredCombinationsCount,
        understaffedCombinations: gaps.length,
        isFullyCovered: gaps.length === 0
      },
      workloadDistribution
    };
  }
};


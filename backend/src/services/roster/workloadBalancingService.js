export const workloadBalancingService = {
  /**
   * Rank eligible employees deterministically using fair workload and soft constraints
   */
  rankCandidates: ({
    candidates,
    date,
    dayOfWeek,
    brandId,
    processId,
    workloadState
  }) => {
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6; // Sunday or Saturday

    const scored = candidates.map(candidate => {
      const { employee, assignmentDetails, hasPendingLeave } = candidate;
      const userId = employee.id;

      const daysAssigned = workloadState.workloadMap.get(userId) || 0;
      const consecutiveDays = workloadState.consecutiveDaysMap.get(userId) || 0;
      const weekendDays = workloadState.weekendDaysMap.get(userId) || 0;
      const lastBrandId = workloadState.lastBrandMap.get(userId) || null;

      let score = 0;

      // 1. Primary: Workload balancing (fewer days = lower score = higher priority)
      score += daysAssigned * 100;

      // 2. Consecutive Days Penalty (avoid > 6 consecutive days)
      if (consecutiveDays >= 6) {
        score += 2000; // Strong penalty to encourage weekly off / rest
      } else if (consecutiveDays >= 5) {
        score += 400;
      } else {
        score += consecutiveDays * 25;
      }

      // 3. Dedicated Brand Preference
      if (assignmentDetails.assignment_type === 'DEDICATED') {
        score -= 60; // Reward dedicated staff for their designated brand
      }

      // 4. Brand Continuity
      if (lastBrandId === brandId) {
        score -= 20; // Continuity bonus
      }

      // 5. Weekend Duty Distribution
      if (isWeekend) {
        score += weekendDays * 80;
      }

      // 6. Pending Leave Soft Risk
      if (hasPendingLeave) {
        score += 15;
      }

      return {
        ...candidate,
        score,
        metrics: {
          daysAssigned,
          consecutiveDays,
          weekendDays,
          isDedicated: assignmentDetails.assignment_type === 'DEDICATED'
        }
      };
    });

    // Sort deterministically: lowest score first, tie-break by employee ID ascending (supports ObjectId strings)
    scored.sort((a, b) => {
      if (a.score !== b.score) {
        return a.score - b.score;
      }
      return String(a.employee.id).localeCompare(String(b.employee.id));
    });

    return scored;
  },

  /**
   * Helper to initialize fresh workload tracking structures
   */
  initWorkloadState: () => {
    return {
      workloadMap: new Map(),        // userId -> total days
      consecutiveDaysMap: new Map(), // userId -> current consecutive streak
      weekendDaysMap: new Map(),     // userId -> weekend shifts
      lastBrandMap: new Map(),       // userId -> last brandId
      lastAssignedDateMap: new Map() // userId -> last date string
    };
  },

  /**
   * Update workload state after an assignment is made
   */
  recordAssignment: (workloadState, userId, date, dayOfWeek, brandId) => {
    // Total days
    const curDays = workloadState.workloadMap.get(userId) || 0;
    workloadState.workloadMap.set(userId, curDays + 1);

    // Weekend days
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      const curWeekend = workloadState.weekendDaysMap.get(userId) || 0;
      workloadState.weekendDaysMap.set(userId, curWeekend + 1);
    }

    // Consecutive days check
    const lastDate = workloadState.lastAssignedDateMap.get(userId);
    if (lastDate) {
      const last = new Date(lastDate);
      const cur = new Date(date);
      const diffDays = Math.round((cur.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays === 1) {
        const curStreak = workloadState.consecutiveDaysMap.get(userId) || 1;
        workloadState.consecutiveDaysMap.set(userId, curStreak + 1);
      } else {
        workloadState.consecutiveDaysMap.set(userId, 1);
      }
    } else {
      workloadState.consecutiveDaysMap.set(userId, 1);
    }

    workloadState.lastAssignedDateMap.set(userId, date);
    workloadState.lastBrandMap.set(userId, brandId);
  }
};


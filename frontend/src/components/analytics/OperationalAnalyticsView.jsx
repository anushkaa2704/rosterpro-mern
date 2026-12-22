import React, { useState, useEffect } from 'react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  PieChart, 
  Pie, 
  Cell, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';
import { 
  Activity, 
  Users, 
  Building2, 
  Layers, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  AlertCircle, 
  TrendingUp, 
  ShieldAlert, 
  Info,
  Calendar,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import { adminApi, podLeadApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const HEALTH_COLORS = ['#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

export default function OperationalAnalyticsView({ isPodLeadScoped = false }) {
  const { user } = useAuth();
  const [kpis, setKpis] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      if (isPodLeadScoped) {
        const [mRes, aRes] = await Promise.all([
          podLeadApi.getPodMetrics(),
          podLeadApi.getPodAnalytics()
        ]);
        if (mRes.data.success) setKpis(mRes.data.metrics);
        if (aRes.data.success) setAnalytics(aRes.data.analytics);
      } else {
        const [mRes, aRes] = await Promise.all([
          adminApi.getMetrics(),
          adminApi.getAnalytics()
        ]);
        if (mRes.data.success) setKpis(mRes.data.metrics);
        if (aRes.data.success) setAnalytics(aRes.data.analytics);
      }
    } catch (err) {
      console.error('Failed to load operational analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isPodLeadScoped]);

  if (loading) {
    return (
      <div className="py-20 text-center flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin text-[#FF4D6D]" />
        <span className="text-xs text-[#9CA3AF]">Synthesizing live operational metrics and charts...</span>
      </div>
    );
  }

  // Roster Health Donut data
  const healthPieData = analytics?.rosterHealth ? [
    { name: 'Assigned Shifts', value: analytics.rosterHealth.assigned || 0, color: '#10B981' },
    { name: 'Coverage Gaps', value: analytics.rosterHealth.gaps || 0, color: '#F59E0B' },
    { name: 'Critical Conflicts', value: analytics.rosterHealth.critical || 0, color: '#EF4444' },
    { name: 'Warnings', value: analytics.rosterHealth.warnings || 0, color: '#950740' }
  ].filter(d => d.value > 0) : [];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* 1. Live Database-Driven KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
        {/* KPI 1: Active Employees */}
        <div className="p-3.5 rounded-2xl bg-[#222226] border border-white/10 relative group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Active Staff</span>
            <Users className="w-3.5 h-3.5 text-[#FF4D6D]" />
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis?.activeEmployees || 0}</div>
          <div className="text-[10px] text-emerald-400 mt-0.5">100% Verified</div>
          <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-[#1A1A1D] border border-white/15 rounded-lg text-[10px] text-[#C5C5C8] w-48 shadow-xl z-20">
            Active frontline customer experience and operations specialists.
          </div>
        </div>

        {/* KPI 2: Active Pods */}
        <div className="p-3.5 rounded-2xl bg-[#222226] border border-white/10 relative group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Active Pods</span>
            <Layers className="w-3.5 h-3.5 text-[#3B82F6]" />
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis?.totalPods || 0}</div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">Supervised Units</div>
          <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-[#1A1A1D] border border-white/15 rounded-lg text-[10px] text-[#C5C5C8] w-48 shadow-xl z-20">
            Cross-functional squads led by designated Pod Leads.
          </div>
        </div>

        {/* KPI 3: Active Brands */}
        <div className="p-3.5 rounded-2xl bg-[#222226] border border-white/10 relative group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">D2C Brands</span>
            <Building2 className="w-3.5 h-3.5 text-[#F59E0B]" />
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis?.totalBrands || 0}</div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">Live Client SLAs</div>
          <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-[#1A1A1D] border border-white/15 rounded-lg text-[10px] text-[#C5C5C8] w-48 shadow-xl z-20">
            Active direct-to-consumer client brand accounts.
          </div>
        </div>

        {/* KPI 4: Active Processes */}
        <div className="p-3.5 rounded-2xl bg-[#222226] border border-white/10 relative group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Processes</span>
            <Clock className="w-3.5 h-3.5 text-[#8B5CF6]" />
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis?.totalProcesses || 0}</div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">CS, ACC, Ret, NDR</div>
          <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-[#1A1A1D] border border-white/15 rounded-lg text-[10px] text-[#C5C5C8] w-48 shadow-xl z-20">
            Operational queues configured across the enterprise.
          </div>
        </div>

        {/* KPI 5: Published Rosters */}
        <div className="p-3.5 rounded-2xl bg-[#222226] border border-white/10 relative group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Published</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis?.publishedRosters || 0}</div>
          <div className="text-[10px] text-[#10B981] mt-0.5">Locked & Active</div>
          <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-[#1A1A1D] border border-white/15 rounded-lg text-[10px] text-[#C5C5C8] w-48 shadow-xl z-20">
            Formally approved and deployed monthly rosters.
          </div>
        </div>

        {/* KPI 6: Staffing Coverage % */}
        <div className="p-3.5 rounded-2xl bg-[#222226] border border-white/10 relative group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Coverage</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#10B981]" />
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis?.coveragePercentage || 0}%</div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">SLA Fulfillment</div>
          <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-[#1A1A1D] border border-white/15 rounded-lg text-[10px] text-[#C5C5C8] w-48 shadow-xl z-20">
            Total assigned shifts divided by contractual minimum required shifts.
          </div>
        </div>

        {/* KPI 7: Open Critical Conflicts */}
        <div className="p-3.5 rounded-2xl bg-[#222226] border border-white/10 relative group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Blockers</span>
            <ShieldAlert className={`w-3.5 h-3.5 ${kpis?.openCriticalConflicts > 0 ? 'text-[#EF4444]' : 'text-[#10B981]'}`} />
          </div>
          <div className={`text-xl font-extrabold mt-1 ${kpis?.openCriticalConflicts > 0 ? 'text-[#EF4444]' : 'text-white'}`}>
            {kpis?.openCriticalConflicts || 0}
          </div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">
            {kpis?.openCriticalConflicts > 0 ? 'Action Required' : '0 Violations'}
          </div>
          <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-[#1A1A1D] border border-white/15 rounded-lg text-[10px] text-[#C5C5C8] w-48 shadow-xl z-20">
            Critical hard constraint violations blocking roster publication.
          </div>
        </div>

        {/* KPI 8: Pending Leaves */}
        <div className="p-3.5 rounded-2xl bg-[#222226] border border-white/10 relative group">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Pending Leave</span>
            <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
          </div>
          <div className="text-xl font-extrabold text-white mt-1">{kpis?.pendingLeaves || 0}</div>
          <div className="text-[10px] text-[#F59E0B] mt-0.5">Awaiting Review</div>
          <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-2 bg-[#1A1A1D] border border-white/15 rounded-lg text-[10px] text-[#C5C5C8] w-48 shadow-xl z-20">
            Unapproved leave requests that may impact upcoming schedule stability.
          </div>
        </div>
      </div>

      {/* 2. Primary Charts Grid: Brand Coverage & Workforce Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Brand Coverage (Required vs Assigned) */}
        <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#FF4D6D]" />
                Brand Staffing SLA Coverage
              </h3>
              <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                Contractual minimum staffing requirement versus assigned headcount.
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.brandCoverage || []} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="brandCode" stroke="#9CA3AF" tick={{ fontSize: 10 }} />
                <YAxis stroke="#9CA3AF" tick={{ fontSize: 10 }} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1A1A1D', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', fontSize: '11px' }}
                  itemStyle={{ color: '#FFFFFF' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="required" fill="#4E4E50" name="Required SLA" radius={[4, 4, 0, 0]} />
                <Bar dataKey="assigned" fill="#10B981" name="Assigned Staff" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Workforce Distribution by Pod */}
        <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#3B82F6]" />
                Workforce Distribution by Pod
              </h3>
              <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                Active specialist headcount grouped across operational squads.
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.workforceDistribution || []} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="podCode" stroke="#9CA3AF" tick={{ fontSize: 10 }} />
                <YAxis stroke="#9CA3AF" tick={{ fontSize: 10 }} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1A1A1D', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', fontSize: '11px' }}
                  itemStyle={{ color: '#FFFFFF' }}
                />
                <Bar dataKey="memberCount" fill="#950740" name="Specialists" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 3. Secondary Charts Grid: Workload Distribution & Roster Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart 3: Workload Distribution Histogram */}
        <div className="lg:col-span-2 bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#FF4D6D]" />
                Specialist Working Days Histogram
              </h3>
              <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                Distribution of monthly scheduled working days across frontline specialists.
              </p>
            </div>
            <div className="text-xs font-mono text-[#10B981] bg-[#10B981]/10 px-2.5 py-1 rounded-lg border border-[#10B981]/20">
              Avg: {analytics?.avgWorkload || 0} Days
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.workloadHistogram || []} margin={{ top: 10, right: 10, left: -20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="range" stroke="#9CA3AF" tick={{ fontSize: 10 }} />
                <YAxis stroke="#9CA3AF" tick={{ fontSize: 10 }} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1A1A1D', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', fontSize: '11px' }}
                  itemStyle={{ color: '#FFFFFF' }}
                />
                <Bar dataKey="count" fill="#C3073F" name="Specialist Headcount" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Roster Health Donut */}
        <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
          <div className="pb-3 border-b border-white/10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#10B981]" />
              Roster Health Composition
            </h3>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5">
              Assigned shifts vs gaps vs integrity conflicts.
            </p>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {healthPieData.length === 0 ? (
              <div className="text-xs text-[#9CA3AF]">Zero data available.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={healthPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {healthPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#1A1A1D', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', fontSize: '11px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* 4. Chart 5: Monthly Coverage & Shortage Trends */}
      <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#10B981]" />
              Monthly Staffing Coverage & Compliance Trends
            </h3>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5">
              Historical progression of SLA coverage rate across generated roster months.
            </p>
          </div>
        </div>

        <div className="h-56 w-full">
          {analytics?.monthlyTrends && analytics.monthlyTrends.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.monthlyTrends} margin={{ top: 10, right: 20, left: -10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="month" stroke="#9CA3AF" tick={{ fontSize: 10 }} />
                <YAxis stroke="#9CA3AF" tick={{ fontSize: 10 }} domain={[0, 100]} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1A1A1D', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', fontSize: '11px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="coveragePercent" stroke="#10B981" strokeWidth={2} name="Coverage SLA %" dot={{ r: 4 }} />
                <Line type="monotone" dataKey="hardViolations" stroke="#EF4444" strokeWidth={2} name="Hard Violations" dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="py-16 text-center text-xs text-[#9CA3AF]">
              Single month recorded. Additional trend lines will render as future monthly rosters are generated.
            </div>
          )}
        </div>
      </div>

      {/* 5. Qualitative Insights & Outlier Callouts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* High Workload Insights */}
        <div className="p-4 bg-[#1A1A1D] border border-white/10 rounded-2xl space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/5">
            <span className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
              High Workload Specialists (≥ 24 Days)
            </span>
            <span className="text-[10px] text-[#9CA3AF]">Monitored for burnout</span>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {analytics?.highWorkloadEmployees && analytics.highWorkloadEmployees.length > 0 ? (
              analytics.highWorkloadEmployees.map(emp => (
                <div key={emp.userId} className="p-2.5 bg-[#222226] rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">{emp.name}</div>
                    <div className="text-[10px] text-[#9CA3AF]">{emp.podName} • {emp.employeeId}</div>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-extrabold text-[#F59E0B]">{emp.workingDays}</span>
                    <span className="text-[10px] text-[#9CA3AF] ml-1">Days</span>
                    <div className="text-[9px] text-[#9CA3AF]">{emp.weekendDays} weekend shifts</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs text-[#9CA3AF] py-4 text-center">
                Balanced workload! No employees exceed the 24-day working threshold.
              </div>
            )}
          </div>
        </div>

        {/* Low Workload Insights (e.g. 5-day queues or shared) */}
        <div className="p-4 bg-[#1A1A1D] border border-white/10 rounded-2xl space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/5">
            <span className="text-xs font-bold text-white uppercase flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#3B82F6]" />
              Low Scheduled Capacity (≤ 14 Days)
            </span>
            <span className="text-[10px] text-[#9CA3AF]">Brand-schedule dependent</span>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {analytics?.lowWorkloadEmployees && analytics.lowWorkloadEmployees.length > 0 ? (
              analytics.lowWorkloadEmployees.map(emp => (
                <div key={emp.userId} className="p-2.5 bg-[#222226] rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">{emp.name}</div>
                    <div className="text-[10px] text-[#9CA3AF]">{emp.podName} • {emp.employeeId}</div>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-extrabold text-[#60A5FA]">{emp.workingDays}</span>
                    <span className="text-[10px] text-[#9CA3AF] ml-1">Days</span>
                    <div className="text-[9px] text-[#9CA3AF]">Shared 5-day/week queue</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs text-[#9CA3AF] py-4 text-center">
                Full utilization across all frontline specialists.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


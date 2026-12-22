import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend
} from 'recharts';
import DashboardLayout from '../components/dashboard/DashboardLayout';
import EmployeeDirectory from '../components/employees/EmployeeDirectory';
import BrandDirectory from '../components/brands/BrandDirectory';
import ProcessManagement from '../components/brands/ProcessManagement';
import OperatingCalendarManager from '../components/calendar/OperatingCalendarManager';
import AssignmentManager from '../components/assignments/AssignmentManager';
import AvailabilityCalendar from '../components/availability/AvailabilityCalendar';
import LeaveManager from '../components/availability/LeaveManager';
import LeaveApprovalDashboard from '../components/availability/LeaveApprovalDashboard';
import WeeklyOffManager from '../components/availability/WeeklyOffManager';
import CompOffManager from '../components/availability/CompOffManager';
import MonthlyRosterGenerator from '../components/roster/MonthlyRosterGenerator';
import RosterPreviewGrid from '../components/roster/RosterPreviewGrid';
import OperationalAnalyticsView from '../components/analytics/OperationalAnalyticsView';
import ConflictResolutionCenter from '../components/conflicts/ConflictResolutionCenter';
import { useAuth } from '../context/AuthContext';
import { adminApi } from '../services/api';
import {
  Users,
  Layers,
  Building2,
  Calendar,
  CheckCircle,
  XCircle,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Clock,
  Search,
  ShieldCheck,
  Activity,
  RefreshCw,
  Filter,
  Check,
  X,
  UserCheck,
  Award,
  RotateCcw,
  Sparkles,
  Trash2
} from 'lucide-react';

export default function AdminDashboard() {
  const { user: authUser } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [rosterSubView, setRosterSubView] = useState('preview'); // 'preview' | 'generator'
  const [activeGeneratedRosterId, setActiveGeneratedRosterId] = useState(null);
  const [leaveViewMode, setLeaveViewMode] = useState('approvals'); // 'approvals' | 'history'
  const [calendarTargetBPId, setCalendarTargetBPId] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [pods, setPods] = useState([]);
  const [brands, setBrands] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [roster, setRoster] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPodFilter, setSelectedPodFilter] = useState('ALL');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [
        metricsRes,
        employeesRes,
        podsRes,
        brandsRes,
        leavesRes,
        rosterRes,
        auditRes
      ] = await Promise.all([
        adminApi.getMetrics(),
        adminApi.getEmployees(),
        adminApi.getPods(),
        adminApi.getBrands(),
        adminApi.getLeaves(),
        adminApi.getFullRoster('2026-11'),
        adminApi.getAuditLogs(20)
      ]);

      if (metricsRes.data.success) setMetrics(metricsRes.data.metrics);
      if (employeesRes.data.success) setEmployees(employeesRes.data.employees);
      if (podsRes.data.success) setPods(podsRes.data.pods);
      if (brandsRes.data.success) setBrands(brandsRes.data.brands);
      if (leavesRes.data.success) setLeaves(leavesRes.data.leaves);
      if (rosterRes.data.success) setRoster(rosterRes.data.schedules);
      if (auditRes.data.success) setAuditLogs(auditRes.data.logs);
    } catch (err) {
      console.error('[AdminDashboard] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleToggleEmployeeStatus = async (id, currentStatus) => {
    try {
      const newStatus = currentStatus === 1 ? 0 : 1;
      await adminApi.toggleEmployeeStatus(id, newStatus);
      setEmployees(prev => prev.map(emp => emp.id === id ? { ...emp, is_active: newStatus } : emp));
      setMessage({ type: 'success', text: `Employee status updated successfully.` });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to update employee status.' });
    }
  };

  const handleReviewLeave = async (leaveId, status) => {
    setActionLoading(true);
    try {
      await adminApi.reviewLeave(leaveId, status, `Reviewed and ${status.toLowerCase()} by Super Admin.`);
      setLeaves(prev => prev.map(l => l.id === leaveId ? { ...l, status } : l));
      setMessage({ type: 'success', text: `Leave request has been ${status}.` });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to update leave.' });
    } finally {
      setActionLoading(false);
    }
  };

  const filteredEmployees = employees.filter(emp => {
    const matchesSearch = emp.name.toLowerCase().includes(employeeSearch.toLowerCase()) ||
      emp.email.toLowerCase().includes(employeeSearch.toLowerCase()) ||
      (emp.assigned_brand && emp.assigned_brand.toLowerCase().includes(employeeSearch.toLowerCase()));
    const matchesPod = selectedPodFilter === 'ALL' || emp.pod_id === parseInt(selectedPodFilter);
    return matchesSearch && matchesPod;
  });

  const filteredRoster = roster.filter(s => {
    if (selectedPodFilter === 'ALL') return true;
    return s.pod_id === parseInt(selectedPodFilter);
  });

  const tabs = [
    { id: 'overview', label: 'Organization Overview', icon: Activity },
    { id: 'employees', label: 'Workforce & Pods', icon: Users },
    { id: 'brands', label: 'Brand Directory', icon: Building2 },
    { id: 'assignments', label: 'Brand Assignments', icon: Layers },
    { id: 'roster', label: 'Master Roster', icon: Clock },
    { id: 'leaves', label: 'Leave Governance', icon: AlertCircle },
    { id: 'calendars', label: 'Operating Calendars', icon: Calendar }
  ];

  // Dynamic Chart Data 1: Pod Capacity & Member Strength (Bar Chart)
  const podChartData = pods.map(pod => {
    const matchingCount = employees.filter(e => e.pod_id === pod.id).length;
    return {
      name: pod.code || pod.name.replace('Pod ', ''),
      fullName: pod.name,
      Specialists: matchingCount,
      Target: 10
    };
  });

  // Dynamic Chart Data 2: D2C Brand Allocation (Donut / Pie Chart)
  const BRAND_PALETTE = ['#C3073F', '#10B981', '#3B82F6', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'];
  const brandChartData = brands.map((b, idx) => {
    const assignedCount = b.assigned_staff_count !== undefined && b.assigned_staff_count !== null
      ? b.assigned_staff_count
      : employees.filter(e => (e.assigned_brands || '').includes(b.name)).length;
    return {
      name: b.name,
      code: b.code || b.name.substring(0, 4).toUpperCase(),
      value: assignedCount > 0 ? assignedCount : (employees.length === 0 ? 0 : 0.001),
      actualCount: assignedCount,
      calendar: b.operating_calendar || '365_DAYS',
      color: BRAND_PALETTE[idx % BRAND_PALETTE.length]
    };
  });

  const getShiftBadge = (type) => {
    switch (type) {
      case 'MORNING':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">MORNING (07-15:30)</span>;
      case 'AFTERNOON':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">AFTERNOON (15-23:30)</span>;
      case 'NIGHT':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">NIGHT (23-07:30)</span>;
      case 'WEEKLY_OFF':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-[#9CA3AF] border border-white/15">WEEKLY OFF</span>;
      case 'LEAVE':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#8F2232]/40 text-[#FF85A1] border border-[#C3073F]/40">ON LEAVE</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/5 text-white/50">{type}</span>;
    }
  };

  return (
    <DashboardLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      tabs={tabs}
      title="Operations Governance & Administration"
      subtitle="Super Admin Command Center for 30+ Workforce, Pods, and Brand SLAs"
    >
      {/* Alert Notification Toast */}
      {message && (
        <div className={`mb-6 p-4 rounded-xl border flex items-center justify-between text-xs font-semibold ${message.type === 'success'
          ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
          : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
          }`}>
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-white/60 hover:text-white">✕</button>
        </div>
      )}

      {loading ? (
        <div className="py-24 text-center">
          <div className="w-8 h-8 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-[#9CA3AF]">Loading organization data from SQLite relational database...</p>
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Metric Cards Row */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">Total Staff</div>
                  <div className="text-2xl font-extrabold text-white mt-1">{metrics?.totalEmployees ?? employees.length}</div>
                  <div className="text-[10px] text-emerald-400 mt-1 font-semibold">
                    {employees.length > 0 ? `${employees.length} enrolled` : '0 enrolled'}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">Active Pods</div>
                  <div className="text-2xl font-extrabold text-white mt-1">{metrics?.totalPods ?? pods.length}</div>
                  <div className="text-[10px] text-[#9CA3AF] mt-1">
                    {pods.length > 0 ? pods.map(p => p.name.replace('Pod ', '')).join(', ') : 'None'}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">D2C Brands</div>
                  <div className="text-2xl font-extrabold text-white mt-1">{metrics?.totalBrands ?? brands.length}</div>
                  <div className="text-[10px] text-emerald-400 mt-1">
                    {brands.length > 0 ? `${brands.length} active` : '0 active'}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">Processes</div>
                  <div className="text-2xl font-extrabold text-white mt-1">{metrics?.totalProcesses ?? 0}</div>
                  <div className="text-[10px] text-[#9CA3AF] mt-1">CS, ACC, Ret, NDR</div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider">Pending Leaves</div>
                  <div className="text-2xl font-extrabold text-[#FF4D6D] mt-1">{metrics?.pendingLeaves ?? leaves.filter(l => l.status === 'PENDING').length}</div>
                  <div className="text-[10px] text-amber-400 mt-1">Requires review</div>
                </div>

                <div 
                  onClick={() => setActiveTab('roster')}
                  className="p-4 rounded-xl bg-[#222226] border border-white/10 hover:border-[#FF4D6D]/50 transition cursor-pointer group"
                  title="Click to view Master Roster"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase tracking-wider group-hover:text-white transition">Live Coverage</div>
                    <Clock className="w-3.5 h-3.5 text-[#FF4D6D] opacity-60 group-hover:opacity-100" />
                  </div>
                  <div className="text-2xl font-extrabold text-white mt-1">{metrics?.coverageRate != null ? `${metrics.coverageRate}%` : '0%'}</div>
                  <div className="text-[10px] text-amber-400 mt-1 font-semibold flex items-center justify-between">
                    <span>{metrics?.totalGapsCount ?? 0} gaps</span>
                    <span className="text-[#FF4D6D] text-[10px] font-bold group-hover:underline">Open Roster →</span>
                  </div>
                </div>
              </div>

              {/* DYNAMIC VISUAL OPERATIONAL CHARTS (Recharts) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* 1. Bar Chart: Pod Capacity & Member Strength */}
                <div className="p-5 rounded-2xl bg-[#222226] border border-white/10 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between pb-2 border-b border-white/5">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-[#FF4D6D]" />
                        Pod Headcount & Staffing Capacity
                      </h3>
                      <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                        Active operations specialists mapped per operational pod
                      </p>
                    </div>
                  </div>

                  <div className="h-60 w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={podChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#2D2D32" vertical={false} />
                        <XAxis
                          dataKey="name"
                          stroke="#9CA3AF"
                          tick={{ fill: '#9CA3AF', fontSize: 11 }}
                          axisLine={{ stroke: '#3F3F46' }}
                        />
                        <YAxis
                          stroke="#9CA3AF"
                          tick={{ fill: '#9CA3AF', fontSize: 11 }}
                          axisLine={{ stroke: '#3F3F46' }}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#1A1A1D',
                            border: '1px solid rgba(195, 7, 63, 0.4)',
                            borderRadius: '12px',
                            color: '#FFFFFF',
                            fontSize: '12px',
                            boxShadow: '0 8px 24px rgba(0,0,0,0.5)'
                          }}
                          itemStyle={{ color: '#FF4D6D' }}
                          cursor={{ fill: 'rgba(255, 255, 255, 0.03)' }}
                        />
                        <Bar
                          dataKey="Specialists"
                          fill="#C3073F"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={45}
                        />
                        <Bar
                          dataKey="Target"
                          fill="#374151"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={45}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex items-center justify-center gap-6 text-[11px] text-[#9CA3AF] pt-1">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded bg-[#C3073F]" />
                      Active Specialists
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded bg-[#374151]" />
                      Target SLA Capacity (10)
                    </span>
                  </div>
                </div>

                {/* 2. Donut / Pie Chart: Brand Allocation */}
                <div className="p-5 rounded-2xl bg-[#222226] border border-white/10 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between pb-2 border-b border-white/5">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#FF4D6D]" />
                        D2C Brand Workforce Distribution
                      </h3>
                      <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                        Headcount share across 365-day and custom retail brands
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                      Real-time Allocation
                    </span>
                  </div>

                  {brands.length === 0 ? (
                    <div className="h-60 w-full flex flex-col items-center justify-center text-center p-6 text-xs text-[#9CA3AF]">
                      <Building2 className="w-8 h-8 text-white/20 mb-2" />
                      <p className="font-semibold text-white/70">No client brands enrolled</p>
                      <p className="text-[11px] text-[#9CA3AF] mt-1">Add brands in Brand Directory to track workforce distribution.</p>
                    </div>
                  ) : (
                    <>
                      <div className="h-60 w-full relative flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={brandChartData}
                              cx="50%"
                              cy="50%"
                              innerRadius={55}
                              outerRadius={80}
                              paddingAngle={5}
                              dataKey="value"
                            >
                              {brandChartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} stroke="#1A1A1D" strokeWidth={2} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#1A1A1D',
                                border: '1px solid rgba(255, 255, 255, 0.15)',
                                borderRadius: '12px',
                                color: '#FFFFFF',
                                fontSize: '12px',
                                boxShadow: '0 8px 24px rgba(0,0,0,0.5)'
                              }}
                              formatter={(value, name, item) => [
                                `${item.payload.actualCount !== undefined ? item.payload.actualCount : value} Specialists (${item.payload.calendar})`,
                                item.payload.name
                              ]}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                          <span className="text-xl font-black text-white">{employees.length}</span>
                          <span className="text-[9px] uppercase tracking-wider text-[#9CA3AF] font-bold">Staff</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] pt-1">
                        {brandChartData.map((b) => (
                          <span key={b.name} className="flex items-center gap-1.5 text-white/90 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: b.color }} />
                            {b.name} ({b.actualCount !== undefined ? b.actualCount : b.value})
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Pods Grid */}
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-3 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#C3073F]" />
                  Operational Pod Breakdown
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {pods.map(pod => (
                    <div key={pod.id} className="p-5 rounded-2xl bg-[#222226] border border-white/10 hover:border-white/20 transition-all">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-white/10 text-white/80">
                          {pod.code}
                        </span>
                        <span className="text-xs font-bold text-emerald-400">
                          {employees.filter(e => e.pod_id === pod.id).length} Members
                        </span>
                      </div>
                      <h4 className="font-bold text-white text-base">{pod.name}</h4>
                      <p className="text-xs text-[#9CA3AF] mt-1">{pod.description}</p>
                      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                        <span className="text-[#9CA3AF]">Lead:</span>
                        <span className="font-semibold text-white">{pod.lead_name || 'Assigned Lead'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Summary of Recent Audit Events */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#C3073F]" />
                    Live Security & RBAC Activity Stream
                  </h3>
                  <button
                    onClick={() => setActiveTab('audit')}
                    className="text-xs font-semibold text-[#FF4D6D] hover:underline"
                  >
                    View Full Audit Trail →
                  </button>
                </div>
                <div className="bg-[#222226] border border-white/10 rounded-2xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#1A1A1D] text-[#9CA3AF] uppercase text-[10px] border-b border-white/10">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Timestamp</th>
                        <th className="px-4 py-3 font-semibold">Actor</th>
                        <th className="px-4 py-3 font-semibold">Role</th>
                        <th className="px-4 py-3 font-semibold">Action</th>
                        <th className="px-4 py-3 font-semibold">Resource</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {auditLogs.slice(0, 5).map(log => (
                        <tr key={log.id} className="hover:bg-white/5 transition-colors">
                          <td className="px-4 py-2.5 text-[#9CA3AF] font-mono text-[11px]">{new Date(log.created_at).toLocaleTimeString()}</td>
                          <td className="px-4 py-2.5 text-white font-medium">{log.actor_name || log.actor_email || 'System'}</td>
                          <td className="px-4 py-2.5">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white/80">
                              {log.actor_role}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-[#FF4D6D]">{log.action}</td>
                          <td className="px-4 py-2.5 text-[#9CA3AF]">{log.resource_type}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ADVANCED WORKFORCE ANALYTICS & INSIGHTS (Phase 6) */}
          {activeTab === 'analytics' && (
            <OperationalAnalyticsView />
          )}

          {/* DEDICATED CONFLICT RESOLUTION CENTER (Phase 6) */}
          {activeTab === 'conflicts' && (
            <ConflictResolutionCenter />
          )}

          {/* TAB 2: WORKFORCE & PODS - COMPLETE EMPLOYEE MANAGEMENT MODULE */}
          {activeTab === 'employees' && (
            <EmployeeDirectory onEmployeeChange={fetchDashboardData} />
          )}

          {/* TAB 3: PHASE 5 INTELLIGENT MASTER ROSTER */}
          {activeTab === 'roster' && (
            <div className="space-y-6">
              {/* Roster Module Sub-Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#222226] p-3 rounded-2xl border border-white/10">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setRosterSubView('preview')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${rosterSubView === 'preview'
                      ? 'bg-[#950740] text-white shadow-md shadow-[#950740]/30'
                      : 'text-[#9CA3AF] hover:text-white bg-white/5'
                      }`}
                  >
                    <Calendar className="w-4 h-4" />
                    Interactive Schedule Preview & Grid
                  </button>
                  <button
                    onClick={() => setRosterSubView('generator')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${rosterSubView === 'generator'
                      ? 'bg-[#950740] text-white shadow-md shadow-[#950740]/30'
                      : 'text-[#9CA3AF] hover:text-white bg-white/5'
                      }`}
                  >
                    <Clock className="w-4 h-4 text-[#FF4D6D]" />
                    Intelligent Roster Generator
                  </button>
                </div>

                <div className="text-xs text-[#9CA3AF] px-2 font-mono">
                  Deterministic Constraint-Aware Engine
                </div>
              </div>

              {/* Active Sub-View */}
              {rosterSubView === 'generator' ? (
                <MonthlyRosterGenerator
                  onRosterGenerated={(genData) => {
                    setActiveGeneratedRosterId(genData.rosterId);
                    setRosterSubView('preview');
                  }}
                  onSelectRoster={(rosterId) => {
                    setActiveGeneratedRosterId(rosterId);
                    setRosterSubView('preview');
                  }}
                />
              ) : (
                <RosterPreviewGrid
                  initialRosterId={activeGeneratedRosterId}
                  onOpenGenerator={() => setRosterSubView('generator')}
                />
              )}
            </div>
          )}

          {/* TAB: AVAILABILITY MATRIX */}
          {activeTab === 'availability' && (
            <AvailabilityCalendar
              pods={pods}
              brands={brands}
              currentUser={authUser}
            />
          )}

          {/* TAB: LEAVE GOVERNANCE & APPROVALS */}
          {activeTab === 'leaves' && (
            <div className="space-y-6">
              <div className="flex items-center gap-2 bg-[#1A1A1D] border border-[#4E4E50]/40 p-1 rounded-xl w-fit">
                <button
                  onClick={() => setLeaveViewMode('approvals')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition ${leaveViewMode === 'approvals'
                    ? 'bg-gradient-to-r from-[#8F2232] to-[#C3073F] text-white shadow-lg'
                    : 'text-neutral-400 hover:text-white'
                    }`}
                >
                  Approval Queue & Coverage Impact
                </button>
                <button
                  onClick={() => setLeaveViewMode('history')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition ${leaveViewMode === 'history'
                    ? 'bg-gradient-to-r from-[#8F2232] to-[#C3073F] text-white shadow-lg'
                    : 'text-neutral-400 hover:text-white'
                    }`}
                >
                  Leave Quotas & Application History
                </button>
              </div>

              {leaveViewMode === 'approvals' ? (
                <LeaveApprovalDashboard
                  currentUser={authUser}
                  onDecisionMade={fetchDashboardData}
                />
              ) : (
                <LeaveManager
                  currentUser={authUser}
                  onLeaveUpdated={fetchDashboardData}
                />
              )}
            </div>
          )}

          {/* TAB: WEEKLY OFFS */}
          {activeTab === 'weeklyoffs' && (
            <WeeklyOffManager
              currentUser={authUser}
              employees={employees}
            />
          )}

          {/* TAB: COMP-OFF LEDGER */}
          {activeTab === 'compoff' && (
            <CompOffManager
              currentUser={authUser}
              brands={brands}
            />
          )}

          {/* TAB: BRANDS DIRECTORY */}
          {activeTab === 'brands' && (
            <BrandDirectory
              allBrands={brands}
              onBrandCreated={fetchDashboardData}
              onBrandUpdated={fetchDashboardData}
              onSelectBrandForCalendar={(bpId) => {
                setCalendarTargetBPId(bpId);
                setActiveTab('calendars');
              }}
            />
          )}

          {/* TAB: OPERATIONAL PROCESSES */}
          {activeTab === 'processes' && (
            <ProcessManagement
              onSelectProcessForCalendar={(bpId) => {
                setCalendarTargetBPId(bpId);
                setActiveTab('calendars');
              }}
            />
          )}

          {/* TAB: OPERATING CALENDARS & PREVIEW */}
          {activeTab === 'calendars' && (
            <OperatingCalendarManager
              initialBrandProcessId={calendarTargetBPId}
            />
          )}

          {/* TAB: WORKFORCE ASSIGNMENTS */}
          {activeTab === 'assignments' && (
            <AssignmentManager />
          )}

          {/* TAB 6: AUDIT LOGS */}
          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-[#222226] p-4 rounded-xl border border-white/10">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">Immutable RBAC & Security Audit Trail</h3>
                  <p className="text-xs text-[#9CA3AF] mt-0.5">Monitors role authorizations, status modifications, and schedule actions.</p>
                </div>
                <button
                  onClick={fetchDashboardData}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-1.5 border border-white/10 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>

              <div className="bg-[#222226] border border-white/10 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#1A1A1D] text-[#9CA3AF] uppercase text-[10px] border-b border-white/10 tracking-wider">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Log ID</th>
                      <th className="px-4 py-3 font-semibold">Timestamp</th>
                      <th className="px-4 py-3 font-semibold">Actor</th>
                      <th className="px-4 py-3 font-semibold">Role</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Resource</th>
                      <th className="px-4 py-3 font-semibold">IP Address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {auditLogs.map(l => (
                      <tr key={l.id} className="hover:bg-white/5 transition-colors">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-white/40">#{l.id}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#9CA3AF]">
                          {new Date(l.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-white font-semibold">{l.actor_name || l.actor_email || 'System'}</td>
                        <td className="px-4 py-2.5">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white/80">
                            {l.actor_role}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-bold text-[#FF4D6D]">{l.action}</td>
                        <td className="px-4 py-2.5 text-[#9CA3AF]">{l.resource_type} {l.resource_id ? `(#${l.resource_id})` : ''}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-white/40">{l.ip_address || '127.0.0.1'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
}


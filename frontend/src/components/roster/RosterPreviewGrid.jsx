import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  Users,
  Building2,
  Layers,
  Grid,
  Filter,
  Search,
  AlertTriangle,
  ShieldCheck,
  Lock,
  RefreshCw,
  History,
  Eye,
  ChevronLeft,
  ChevronRight,
  ArrowRightLeft,
  UserPlus,
  UserMinus,
  Info,
  Clock,
  Sparkles,
  Send,
  Sliders,
  CheckCircle2,
  FileSpreadsheet,
  Download,
  Plus,
  Trash2
} from 'lucide-react';
import { rosterApi, brandApi, podApi, employeeApi, employeeManagementApi, processApi, leaveApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import GlowButton from '../common/GlowButton';
import CoverageGapsTable from './CoverageGapsTable';
import ConflictsTable from './ConflictsTable';
import ManualAssignmentModal from './ManualAssignmentModal';
import RosterVersionHistoryModal from './RosterVersionHistoryModal';
import PublishRosterModal from './PublishRosterModal';
import { getTodayStr } from '../../lib/utils';

export default function RosterPreviewGrid({
  initialRosterId = null,
  initialVersionId = null,
  isPodLeadScoped = false,
  isEmployeeScoped = false,
  onOpenGenerator = null
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isPodLead = user?.role === 'POD_LEAD';
  const todayStr = getTodayStr();

  // Navigation & View Mode
  const [activeSubTab, setActiveSubTab] = useState('grid'); // 'grid' | 'gaps' | 'conflicts'
  const [viewMode, setViewMode] = useState(isEmployeeScoped ? 'CALENDAR' : isPodLeadScoped ? 'POD' : 'CALENDAR'); // 'CALENDAR' | 'EMPLOYEE' | 'BRAND' | 'PROCESS' | 'POD'

  // Roster metadata & versions
  const [rosters, setRosters] = useState([]);
  const [selectedRosterId, setSelectedRosterId] = useState(initialRosterId);
  const [activeRoster, setActiveRoster] = useState(null);
  const [versions, setVersions] = useState([]);
  const [selectedVersionId, setSelectedVersionId] = useState(initialVersionId);

  // Loaded Roster Data
  const [assignments, setAssignments] = useState([]);
  const [coverageData, setCoverageData] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [approvedLeaves, setApprovedLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [filterBrandId, setFilterBrandId] = useState('ALL');
  const [filterProcessId, setFilterProcessId] = useState('ALL');
  const [filterPodId, setFilterPodId] = useState(isPodLeadScoped && user?.podId ? String(user.podId) : 'ALL');
  const [filterEmployeeId, setFilterEmployeeId] = useState(isEmployeeScoped && user?.id ? String(user.id) : 'ALL');
  const [filterRosterStatus, setFilterRosterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Target Catalogs
  const [brands, setBrands] = useState([]);
  const [pods, setPods] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [holidays, setHolidays] = useState([]);

  const loadHolidays = async (month) => {
    try {
      const res = await rosterApi.getHolidays(month);
      if (res.data?.success) {
        setHolidays(res.data.holidays || []);
      }
    } catch (err) {
      console.error('Failed to load holidays:', err);
    }
  };

  // Modals state
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualModalConfig, setManualModalConfig] = useState({
    mode: 'REPLACE',
    assignment: null,
    targetDate: null,
    targetBrand: null,
    targetProcess: null
  });
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);

  // Load available rosters & catalogs
  useEffect(() => {
    loadRosters();
    loadCatalogs();
  }, []);

  const loadCatalogs = async () => {
    try {
      const [bRes, pRes, eRes, prRes] = await Promise.all([
        brandApi.getBrands({ limit: 100 }),
        podApi.getPods(),
        employeeManagementApi.getEmployees({ limit: 100 }),
        processApi.getCatalogProcesses()
      ]);
      if (bRes.data.success) setBrands(bRes.data.brands || []);
      if (pRes.data.success) setPods(pRes.data.pods || []);
      if (eRes.data.success) setEmployees(eRes.data.employees || []);
      if (prRes.data.success) setProcesses(prRes.data.processes || []);
      loadHolidays('2026-11');

      try {
        const lRes = await leaveApi.getRequests();
        if (lRes.data.success) {
          const approved = (lRes.data.leaves || []).filter(l => l.status === 'APPROVED');
          setApprovedLeaves(approved);
        }
      } catch (err) {
        console.warn('Could not load approved leaves:', err);
      }
    } catch (err) {
      console.error('Failed to load catalogs:', err);
    }
  };

  const loadRosters = async () => {
    try {
      const res = await rosterApi.getRosters();
      if (res.data.success) {
        const rList = res.data.rosters || [];
        setRosters(rList);
        if (rList.length > 0 && !selectedRosterId) {
          setSelectedRosterId(rList[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load rosters list:', err);
    }
  };

  // When selectedRosterId changes, load roster details & versions
  useEffect(() => {
    if (selectedRosterId) {
      loadRosterDetails(selectedRosterId, selectedVersionId);
    }
  }, [selectedRosterId]);

  const loadRosterDetails = async (rosterId, versionId = null) => {
    setLoading(true);
    try {
      const [detailsRes, versionsRes] = await Promise.all([
        rosterApi.getRosterById(rosterId),
        rosterApi.getVersions(rosterId)
      ]);

      if (detailsRes.data.success) {
        const r = detailsRes.data.roster;
        setActiveRoster(r);
        if (r?.month) loadHolidays(r.month);
        const vList = versionsRes.data.versions || [];
        setVersions(vList);

        const targetVId = versionId || (vList.length > 0 ? vList[0].id : null);
        setSelectedVersionId(targetVId);

        if (targetVId) {
          await loadVersionData(rosterId, targetVId);
        }
      }
    } catch (err) {
      console.error('Failed to load roster details:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadVersionData = async (rosterId, versionId) => {
    setRefreshing(true);
    try {
      const [assignRes, covRes, confRes] = await Promise.all([
        rosterApi.getAssignments(rosterId, { versionId }),
        rosterApi.getCoverage(rosterId, { versionId }),
        rosterApi.getConflicts(rosterId, { versionId })
      ]);

      if (assignRes.data.success) setAssignments(assignRes.data.assignments || []);
      if (covRes.data.success) setCoverageData(covRes.data);
      if (confRes.data.success) setConflicts(confRes.data.conflicts || []);
    } catch (err) {
      console.error('Failed to load version details:', err);
    } finally {
      setRefreshing(false);
    }
  };

  // Handle Version Selection Switch
  const handleVersionChange = (newVersionId) => {
    setSelectedVersionId(newVersionId);
    loadVersionData(selectedRosterId, newVersionId);
  };

  // Regeneration Handler
  const handleRegenerate = async () => {
    if (!selectedRosterId || !isAdmin) return;
    setLoading(true);
    try {
      const res = await rosterApi.regenerate(selectedRosterId, {
        notes: `Automated re-optimization run ${new Date().toLocaleTimeString()}`
      });
      if (res.data.success) {
        await loadRosterDetails(selectedRosterId, res.data.versionId);
      }
    } catch (err) {
      console.error('Regeneration error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Helpers for calendar days calculation
  const getDaysInMonth = (yearMonth) => {
    if (!yearMonth) return [];
    const [y, m] = yearMonth.split('-').map(Number);
    const date = new Date(y, m - 1, 1);
    const days = [];
    while (date.getMonth() === m - 1) {
      const dayNum = date.getDate();
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
      days.push({ dayNum, dateStr, weekday });
      date.setDate(date.getDate() + 1);
    }
    return days;
  };

  const daysList = activeRoster ? getDaysInMonth(activeRoster.month) : [];

  // Export Handlers
  const handleExportAssignments = async () => {
    if (!selectedRosterId) return;
    setExporting(true);
    try {
      const params = {};
      if (selectedVersionId) params.versionId = selectedVersionId;
      if (filterBrandId !== 'ALL') params.brandId = filterBrandId;
      if (filterProcessId !== 'ALL') params.processId = filterProcessId;
      if (filterPodId !== 'ALL') params.podId = filterPodId;
      if (filterEmployeeId !== 'ALL') {
        params.employeeId = filterEmployeeId;
        params.userId = filterEmployeeId;
      }

      const res = await rosterApi.exportAssignmentsCsv(selectedRosterId, params);
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `roster_${activeRoster?.month || 'month'}_schedule_matrix.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error('Failed to export assignments CSV:', err);
    } finally {
      setExporting(false);
    }
  };

  const handleExportCoverage = async () => {
    if (!selectedRosterId) return;
    setExporting(true);
    try {
      const params = selectedVersionId ? { versionId: selectedVersionId } : {};
      const res = await rosterApi.exportCoverageCsv(selectedRosterId, params);
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `roster_coverage_gap_report_${activeRoster?.month || 'month'}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error('Failed to export coverage CSV:', err);
    } finally {
      setExporting(false);
    }
  };

  // Filtered assignments
  const filteredAssignments = assignments.filter((a) => {
    if (filterBrandId !== 'ALL' && a.brand_id !== parseInt(filterBrandId, 10)) return false;
    if (filterProcessId !== 'ALL' && a.process_id !== parseInt(filterProcessId, 10)) return false;
    if (filterPodId !== 'ALL' && a.pod_id !== parseInt(filterPodId, 10)) return false;
    if (filterEmployeeId !== 'ALL' && a.user_id !== parseInt(filterEmployeeId, 10)) return false;
    if (isEmployeeScoped && a.user_id !== user?.id) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const empName = a.employee_name || a.user_name || '';
      const empMatch = empName.toLowerCase().includes(q) || (a.employee_id || '').toLowerCase().includes(q);
      const brandMatch = (a.brand_name || '').toLowerCase().includes(q);
      const procMatch = (a.process_name || '').toLowerCase().includes(q);
      if (!empMatch && !brandMatch && !procMatch) return false;
    }
    return true;
  });

  // Filtered rosters by status
  const filteredRosters = rosters.filter(r => {
    if (filterRosterStatus === 'ALL') return true;
    return r.status === filterRosterStatus;
  });

  // Current active version object
  const activeVersion = versions.find(v => v.id === selectedVersionId) || versions[0];
  const criticalConflicts = conflicts.filter(c => c.severity === 'CRITICAL');
  const coveragePercent = coverageData?.summary?.overallCoveragePercent || 0;

  // Quick holiday lookup map
  const holidayMap = {};
  holidays.forEach(h => {
    holidayMap[h.holiday_date] = h;
  });

  return (
    <div className="space-y-4">
      {/* 1. Unified Master Controls Header Card */}
      <div className="bg-[#202024] border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        {/* Left: Active Roster & Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <select
              value={selectedRosterId || ''}
              onChange={(e) => setSelectedRosterId(parseInt(e.target.value, 10))}
              className="bg-[#161619] border border-white/20 focus:border-[#C3073F] focus:outline-none rounded-xl px-3.5 py-2 text-xs text-white font-bold cursor-pointer shadow-sm"
            >
              {rosters.map(r => (
                <option key={r.id} value={r.id}>
                  {r.code} • {r.month} ({r.scope}) - {r.status}
                </option>
              ))}
            </select>
          </div>

          {activeVersion && (
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${activeVersion.status === 'PUBLISHED'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              }`}>
              V{activeVersion.version_number} — {activeVersion.status}
            </span>
          )}

          {/* Sub-Tabs: Schedule Grid vs Gaps vs Audits */}
          <div className="flex items-center gap-1.5 bg-[#161619] border border-white/10 p-1 rounded-xl text-xs">
            <button
              onClick={() => setActiveSubTab('grid')}
              className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${activeSubTab === 'grid'
                ? 'bg-[#950740] text-white shadow-md'
                : 'text-[#9CA3AF] hover:text-white'
                }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Schedule Grid</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/10">{filteredAssignments.length}</span>
            </button>

            <button
              onClick={() => setActiveSubTab('gaps')}
              className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${activeSubTab === 'gaps'
                ? 'bg-[#950740] text-white shadow-md'
                : 'text-[#9CA3AF] hover:text-white'
                }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>Coverage Gaps</span>
              {coverageData?.gaps?.length > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-bold">
                  {coverageData.gaps.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveSubTab('conflicts')}
              className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${activeSubTab === 'conflicts'
                ? 'bg-[#950740] text-white shadow-md'
                : 'text-[#9CA3AF] hover:text-white'
                }`}
            >
              <ShieldCheck className={`w-3.5 h-3.5 ${criticalConflicts.length > 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
              <span>Audits</span>
              {conflicts.length > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/10 text-white font-bold">
                  {conflicts.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          {isAdmin && (
            <>
              <button
                onClick={() => {
                  setManualModalConfig({
                    mode: 'ADD',
                    assignment: null,
                    targetDate: todayStr,
                    targetBrand: null,
                    targetProcess: null
                  });
                  setIsManualModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#950740] to-[#C3073F] text-white text-xs font-bold uppercase tracking-wider hover:from-[#800536] hover:to-[#a80636] shadow-md shadow-[#C3073F]/30 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ Assign Shift</span>
              </button>

              <button
                onClick={() => setIsPublishModalOpen(true)}
                disabled={loading || activeVersion?.status === 'PUBLISHED'}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/15 text-white text-xs font-bold uppercase tracking-wider border border-white/10 transition-all flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
                <span>{activeVersion?.status === 'PUBLISHED' ? 'Published' : 'Publish'}</span>
              </button>
            </>
          )}

          {/* CSV Export & History Icons */}
          <button
            onClick={handleExportAssignments}
            disabled={exporting || !selectedRosterId}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#9CA3AF] hover:text-white border border-white/10 transition cursor-pointer"
            title="Download Excel Schedule Matrix (All Dates in Columns)"
          >
            <Download className="w-4 h-4 text-emerald-400" />
          </button>

          <button
            onClick={() => setIsHistoryModalOpen(true)}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#9CA3AF] hover:text-white border border-white/10 transition cursor-pointer"
            title="Version History"
          >
            <History className="w-4 h-4 text-[#FF4D6D]" />
          </button>

          {isAdmin && (
            <button
              onClick={handleRegenerate}
              disabled={loading}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#9CA3AF] hover:text-white border border-white/10 transition cursor-pointer"
              title="Regenerate & Re-Optimize Roster"
            >
              <RefreshCw className={`w-4 h-4 text-[#FF4D6D] ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* 2. Streamlined View Switcher & Essential Filters Bar */}
      {activeSubTab === 'grid' && (
        <div className="bg-[#202024] border border-white/10 rounded-2xl p-3 shadow-md flex flex-wrap items-center justify-between gap-3">
          {/* View Modes (Calendar vs Matrix Table) */}
          <div className="flex items-center gap-1.5 bg-[#161619] border border-white/10 p-1 rounded-xl text-xs">
            <button
              onClick={() => setViewMode('CALENDAR')}
              className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${viewMode === 'CALENDAR'
                ? 'bg-[#2C2C30] text-white border border-white/20 shadow-sm'
                : 'text-[#9CA3AF] hover:text-white'
                }`}
            >
              <CalendarIcon className="w-3.5 h-3.5 text-[#FF4D6D]" />
              <span>Calendar View</span>
            </button>

            <button
              onClick={() => setViewMode('EMPLOYEE')}
              className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${viewMode === 'EMPLOYEE'
                ? 'bg-[#2C2C30] text-white border border-white/20 shadow-sm'
                : 'text-[#9CA3AF] hover:text-white'
                }`}
            >
              <Users className="w-3.5 h-3.5 text-sky-400" />
              <span>Staff Shift Matrix</span>
            </button>
          </div>

          {/* Essential Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[190px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                placeholder="Search specialist or brand..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#161619] border border-white/15 focus:border-[#C3073F] focus:outline-none rounded-xl pl-8 pr-3 py-1.5 text-xs text-white"
              />
            </div>

            <select
              value={filterPodId}
              onChange={(e) => setFilterPodId(e.target.value)}
              className="bg-[#161619] border border-white/15 focus:border-[#C3073F] focus:outline-none rounded-xl px-3 py-1.5 text-xs text-white cursor-pointer"
            >
              <option value="ALL">All Pods</option>
              {pods.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            <select
              value={filterBrandId}
              onChange={(e) => setFilterBrandId(e.target.value)}
              className="bg-[#161619] border border-white/15 focus:border-[#C3073F] focus:outline-none rounded-xl px-3 py-1.5 text-xs text-white cursor-pointer max-w-[160px] truncate"
            >
              <option value="ALL">All Brands</option>
              {brands.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>

            <div className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] font-mono text-[#9CA3AF] flex items-center gap-1.5">
              <span>Coverage SLA:</span>
              <strong className={`font-bold ${coveragePercent >= 90 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {coveragePercent}%
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* 3. Monthly Public Holidays Strip */}
      {holidays.length > 0 && activeSubTab === 'grid' && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs">
          <div className="flex items-center gap-1.5 text-amber-300 font-bold mr-1">
            <span className="text-sm">🎉</span>
            <span>Monthly Gazetted Holidays:</span>
          </div>
          {holidays.map(h => (
            <div key={h.id} className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px]" title={h.description || h.name}>
              <span className="font-mono font-bold text-amber-300">
                {new Date(h.holiday_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </span>
              <span>•</span>
              <span className="font-medium">{h.name.split('/')[0].split('(')[0].trim()}</span>
            </div>
          ))}
        </div>
      )}

      {/* 4. Streamlined Color Legend */}
      <div className="flex flex-wrap items-center gap-4 px-2 py-0.5 text-[11px] text-[#C5C5C8]">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#10B981]" />
          <span>Covered Shift</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
          <span>Understaffed Gap</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
          <span>Integrity Conflict</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          <span>Gazetted Holiday</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#4E4E50]" />
          <span>Closed / Past Date</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
          <span>Approved Leave</span>
        </div>
      </div>

      {/* VIEW CONTENT */}
      {activeSubTab === 'gaps' && (
        <CoverageGapsTable
          gaps={coverageData?.gaps || []}
          isAdmin={isAdmin}
          onQuickAssign={(gap) => {
            setManualModalConfig({
              mode: 'ADD',
              assignment: null,
              targetDate: gap.date,
              targetBrand: { id: gap.brand_id, name: gap.brand_name },
              targetProcess: { id: gap.process_id, name: gap.process_name }
            });
            setIsManualModalOpen(true);
          }}
        />
      )}

      {activeSubTab === 'conflicts' && (
        <ConflictsTable
          conflicts={conflicts}
          isAdmin={isAdmin}
          onResolveConflict={(c) => {
            const assign = assignments.find(a => a.date === c.date && a.user_id === c.user_id);
            setManualModalConfig({
              mode: 'REPLACE',
              assignment: assign,
              targetDate: c.date,
              targetBrand: null,
              targetProcess: null
            });
            setIsManualModalOpen(true);
          }}
        />
      )}

      {activeSubTab === 'grid' && (
        <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg overflow-x-auto">
          {loading ? (
            <div className="py-16 text-center text-xs text-[#9CA3AF] flex items-center justify-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-[#FF4D6D]" />
              Loading multi-view roster matrix...
            </div>
          ) : daysList.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <CalendarIcon className="w-10 h-10 text-[#FF4D6D] mx-auto opacity-70" />
              <h4 className="text-sm font-bold text-white">No Master Roster Schedules Loaded</h4>
              <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
                No active monthly schedule draft was found. You can generate a full monthly roster or refresh the database.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                {onOpenGenerator && (
                  <button
                    onClick={onOpenGenerator}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#950740] to-[#C3073F] text-white text-xs font-bold shadow-lg shadow-[#C3073F]/30 hover:brightness-110 transition cursor-pointer flex items-center gap-2"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Open Roster Generator
                  </button>
                )}
                <button
                  onClick={() => {
                    loadRosters();
                    loadCatalogs();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 transition cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reload Rosters
                </button>
              </div>
            </div>
          ) : viewMode === 'ORGANIZATION' ? (
            /* ========================================================================= */
            /* 0. ORGANIZATION VIEW (Consolidated Master Organization Schedule Matrix)   */
            /* ========================================================================= */
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-[#1A1A1D] rounded-xl border border-white/10">
                <div>
                  <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#FF4D6D]" />
                    Enterprise Organization Schedule ({activeRoster?.month || 'Selected Period'})
                  </h4>
                  <p className="text-xs text-[#9CA3AF] mt-0.5">
                    Consolidated operational schedule spanning all {brands.length} D2C brands, {pods.length} pods, and {employees.length} specialists.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-lg text-xs font-bold bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30">
                    {coveragePercent}% Overall SLA
                  </span>
                  <span className="px-3 py-1 rounded-lg text-xs font-bold bg-[#2C2C30] text-white border border-white/10">
                    {filteredAssignments.length} Total Shifts
                  </span>
                </div>
              </div>

              {/* Day-by-Day Master Schedule Rollup */}
              <div className="bg-[#1A1A1D] rounded-xl border border-white/10 overflow-hidden">
                <div className="p-3 border-b border-white/10 bg-[#222226] flex items-center justify-between">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">Enterprise Daily Schedule Log</span>
                  <span className="text-[11px] text-[#9CA3AF] font-mono">{daysList.length} Operating Days</span>
                </div>
                <div className="max-h-[550px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#1A1A1D] text-[#9CA3AF] uppercase text-[10px] tracking-wider border-b border-white/10 z-10">
                      <tr>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Day</th>
                        <th className="py-2.5 px-3">Staff Scheduled</th>
                        <th className="py-2.5 px-3">Pods Active</th>
                        <th className="py-2.5 px-3">Brands Covered</th>
                        <th className="py-2.5 px-3">Coverage Status</th>
                        <th className="py-2.5 px-3 text-right">Scheduled Specialists</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {daysList.map(day => {
                        const dayAssignments = filteredAssignments.filter(a => a.date === day.dateStr);
                        const dayPods = Array.from(new Set(dayAssignments.map(a => a.pod_name).filter(Boolean)));
                        const dayBrands = Array.from(new Set(dayAssignments.map(a => a.brand_name).filter(Boolean)));
                        const isPastDate = day.dateStr < todayStr;
                        const hasGaps = !isPastDate && coverageData?.gaps?.some(g => g.date === day.dateStr);
                        const hasCritical = !isPastDate && conflicts.some(c => c.date === day.dateStr && c.severity === 'CRITICAL');
                        const isWeekend = day.weekday === 'Sat' || day.weekday === 'Sun';

                        return (
                          <tr key={day.dateStr} className={`hover:bg-white/[0.02] ${isWeekend ? 'bg-white/[0.01]' : ''}`}>
                            <td className="py-2 px-3 font-mono font-bold text-white">{day.dateStr}</td>
                            <td className="py-2 px-3">
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${isWeekend ? 'text-[#FF85A1] bg-[#8F2232]/20' : 'text-[#9CA3AF]'}`}>
                                {day.weekday}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-bold text-white">
                              {dayAssignments.length}
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex flex-wrap gap-1">
                                {dayPods.map(podName => (
                                  <span key={podName} className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-[#C5C5C8] border border-white/10">
                                    {podName}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-[#9CA3AF]">
                              {dayBrands.length} Brands
                            </td>
                            <td className="py-2 px-3">
                              {isPastDate ? (
                                <span className="text-[10px] font-semibold text-neutral-400 flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-neutral-500" /> Closed / Concluded
                                </span>
                              ) : hasCritical ? (
                                <span className="text-[10px] font-bold text-[#EF4444] flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3" /> Critical Conflict
                                </span>
                              ) : hasGaps ? (
                                <span className="text-[10px] font-bold text-[#F59E0B] flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3" /> Coverage Gap
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-[#10B981] flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Fully Staffed
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <div className="text-[11px] text-[#C5C5C8] font-mono truncate max-w-[280px] ml-auto">
                                {dayAssignments.slice(0, 3).map(a => a.employee_name || a.user_name || 'Specialist').join(', ')}
                                {dayAssignments.length > 3 ? ` +${dayAssignments.length - 3} more` : ''}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : viewMode === 'CALENDAR' ? (
            /* ========================================================================= */
            /* 1. CALENDAR VIEW (Monthly matrix grid showing operating & assignments)   */
            /* ========================================================================= */
            <div className="min-w-[1000px] space-y-4">
              <div className="grid grid-cols-7 gap-2.5">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                  <div key={day} className="text-center font-bold text-[11px] text-[#9CA3AF] uppercase py-2 bg-[#1A1A1D]/60 rounded-xl border border-white/5">
                    {day}
                  </div>
                ))}

                {daysList.map((day) => {
                  const dayAssignments = filteredAssignments.filter(a => a.date === day.dateStr);
                  // Prioritize manual assignments so newly assigned employees are immediately visible at the top
                  const sortedDayAssignments = [...dayAssignments].sort((a, b) => {
                    const aManual = (a.source?.includes('MANUAL') || a.source === 'MANUAL') ? 1 : 0;
                    const bManual = (b.source?.includes('MANUAL') || b.source === 'MANUAL') ? 1 : 0;
                    return bManual - aManual;
                  });
                  const isWeekend = day.weekday === 'Sat' || day.weekday === 'Sun';
                  const isPastDate = day.dateStr < todayStr;
                  const isToday = day.dateStr === todayStr;
                  const holiday = holidayMap[day.dateStr];
                  const hasGaps = !isPastDate && coverageData?.gaps?.some(g => g.date === day.dateStr);
                  const hasCritical = !isPastDate && conflicts.some(c => c.date === day.dateStr && c.severity === 'CRITICAL');

                  return (
                    <div
                      key={day.dateStr}
                      className={`min-h-[140px] rounded-2xl p-2.5 border transition flex flex-col justify-between ${isToday
                        ? 'bg-[#1A1A1D] border-emerald-500/60 shadow-[0_0_15px_rgba(16,185,129,0.15)] ring-1 ring-emerald-500/60'
                        : holiday
                          ? 'bg-amber-950/20 border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.1)]'
                          : isPastDate
                            ? 'bg-[#141416]/80 border-white/5 opacity-60'
                            : hasCritical
                              ? 'bg-[#EF4444]/10 border-[#EF4444]/40'
                              : hasGaps
                                ? 'bg-[#F59E0B]/5 border-[#F59E0B]/25'
                                : isWeekend
                                  ? 'bg-[#1D1D21] border-white/5'
                                  : 'bg-[#1A1A1D] border-white/10'
                        }`}
                    >
                      <div className="flex items-center justify-between pb-1.5 border-b border-white/5">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-black text-xs ${isPastDate ? 'text-neutral-500' : 'text-white'}`}>
                            {day.dayNum}
                          </span>
                          {isToday && (
                            <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              TODAY
                            </span>
                          )}
                          {holiday && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 truncate max-w-[95px]" title={holiday.name}>
                              🎉 {holiday.name.split('/')[0].split('(')[0].trim()}
                            </span>
                          )}
                          {isPastDate && !holiday && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-white/5 text-neutral-400 uppercase tracking-tight">
                              Past
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {hasGaps && (
                            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" title="Coverage gap" />
                          )}
                          <span className="text-[10px] text-[#9CA3AF] font-mono">
                            {isPastDate ? (sortedDayAssignments.length > 0 ? `${sortedDayAssignments.length} past` : 'closed') : `${sortedDayAssignments.length} shifts`}
                          </span>
                        </div>
                      </div>

                      {/* Assigned Chips in Day Box */}
                      <div className="space-y-1 my-1.5 overflow-y-auto max-h-[105px] pr-0.5">
                        {/* Approved Leaves for this day */}
                        {approvedLeaves
                          .filter(l => day.dateStr >= l.start_date && day.dateStr <= l.end_date)
                          .map(l => (
                            <div
                              key={`leave-${l.id}`}
                              className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/40 flex items-center justify-between"
                              title={`Approved Leave: ${l.user_name} (${l.leave_type})`}
                            >
                              <span className="truncate max-w-[85px]">{l.user_name}</span>
                              <span className="text-[9px] font-bold text-[#60A5FA] uppercase">LEAVE</span>
                            </div>
                          ))
                        }

                        {sortedDayAssignments.slice(0, 5).map((asgn) => {
                          const isManual = asgn.source?.includes('MANUAL') || asgn.source === 'MANUAL';
                          const displayName = asgn.employee_name || asgn.user_name || 'Specialist';
                          return (
                            <div
                              key={asgn.id}
                              onClick={() => {
                                if (isAdmin) {
                                  setManualModalConfig({
                                    mode: 'REPLACE',
                                    assignment: asgn,
                                    targetDate: day.dateStr,
                                    targetBrand: null,
                                    targetProcess: null
                                  });
                                  setIsManualModalOpen(true);
                                }
                              }}
                              className={`group/chip px-1.5 py-0.5 rounded text-[10px] font-medium flex items-center justify-between transition cursor-pointer ${isPastDate
                                ? 'bg-white/5 text-neutral-400 border border-white/5'
                                : isManual
                                  ? 'bg-[#950740]/40 text-[#FF85A1] border border-[#C3073F]/70 shadow-[0_0_8px_rgba(195,7,63,0.3)]'
                                  : 'bg-[#2A2A2E] text-[#D1D5DB] hover:bg-[#34343A] border border-white/5'
                                }`}
                              title={`${displayName} (${asgn.brand_name} - ${asgn.process_name})${isManual ? ' [MANUALLY ASSIGNED]' : ''} — Click to swap or remove`}
                            >
                              <span className="truncate max-w-[75px] flex items-center gap-1 font-medium">
                                {isManual && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF4D6D] inline-block shrink-0 animate-pulse" title="Manually Assigned" />
                                )}
                                {displayName}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-[9px] text-[#9CA3AF] uppercase truncate max-w-[34px]">
                                  {asgn.brand_code || asgn.brand_name?.substring(0, 4)}
                                </span>
                                {isAdmin && !isPastDate && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setManualModalConfig({
                                        mode: 'REMOVE',
                                        assignment: asgn,
                                        targetDate: day.dateStr,
                                        targetBrand: null,
                                        targetProcess: null
                                      });
                                      setIsManualModalOpen(true);
                                    }}
                                    className="opacity-0 group-hover/chip:opacity-100 p-0.5 rounded hover:bg-rose-500/30 text-rose-400 hover:text-rose-200 transition"
                                    title="Remove this employee from shift"
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {sortedDayAssignments.length > 5 && (
                          <div
                            onClick={() => {
                              if (isAdmin) {
                                setManualModalConfig({
                                  mode: 'ADD',
                                  assignment: null,
                                  targetDate: day.dateStr,
                                  targetBrand: null,
                                  targetProcess: null
                                });
                                setIsManualModalOpen(true);
                              }
                            }}
                            className="text-[9px] text-[#FF4D6D] font-bold text-center cursor-pointer hover:underline"
                          >
                            +{sortedDayAssignments.length - 5} more
                          </div>
                        )}

                        {sortedDayAssignments.length === 0 && (
                          <div className="text-[10px] text-neutral-500 italic text-center py-2">
                            {isPastDate ? 'Closed / No shifts' : 'Closed / No shifts'}
                          </div>
                        )}
                      </div>

                      {/* Quick Add for Admin (Active/Future dates only) */}
                      {isAdmin && !isPastDate && (
                        <button
                          onClick={() => {
                            setManualModalConfig({
                              mode: 'ADD',
                              assignment: null,
                              targetDate: day.dateStr,
                              targetBrand: null,
                              targetProcess: null
                            });
                            setIsManualModalOpen(true);
                          }}
                          className="w-full py-0.5 text-[10px] font-semibold text-[#FF4D6D] hover:text-white bg-[#950740]/25 hover:bg-[#950740]/50 border border-[#950740]/40 rounded transition text-center cursor-pointer flex items-center justify-center gap-1"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          Assign
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === 'EMPLOYEE' ? (
            /* ========================================================================= */
            /* 2. EMPLOYEE VIEW (Per-employee monthly row with shifts & off-days)        */
            /* ========================================================================= */
            <div className="min-w-[1200px]">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF] bg-[#1A1A1D]/60">
                    <th className="py-2.5 px-3 sticky left-0 bg-[#222226] z-10 w-48">Employee</th>
                    <th className="py-2.5 px-3 text-center w-16">Total</th>
                    {daysList.map(d => (
                      <th key={d.dateStr} className="py-2 px-1 text-center font-mono">
                        <div>{d.dayNum}</div>
                        <div className="text-[9px] text-[#6B7280]">{d.weekday[0]}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {employees
                    .filter(emp => !isEmployeeScoped || emp.id === user?.id)
                    .map((emp) => {
                      const empAssignments = filteredAssignments.filter(a => a.user_id === emp.id);
                      return (
                        <tr key={emp.id} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 px-3 sticky left-0 bg-[#222226] z-10 whitespace-nowrap">
                            <div className="font-semibold text-white">{emp.name}</div>
                            <div className="text-[10px] text-[#9CA3AF]">{emp.pod_name || emp.employee_id}</div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-[#FF4D6D]">
                            {empAssignments.length}
                          </td>
                          {daysList.map(d => {
                            const asgn = empAssignments.find(a => a.date === d.dateStr);
                            const isApprovedLeave = approvedLeaves.some(l =>
                              l.user_id === emp.id &&
                              d.dateStr >= l.start_date &&
                              d.dateStr <= l.end_date
                            );

                            return (
                              <td key={d.dateStr} className="py-1 px-1 text-center">
                                {isApprovedLeave ? (
                                  <div
                                    className="w-6 h-6 mx-auto rounded flex items-center justify-center bg-[#3B82F6]/25 text-[#60A5FA] border border-[#3B82F6]/60 font-bold text-[9px] shadow-[0_0_8px_rgba(59,130,246,0.3)] cursor-help"
                                    title={`Approved Leave (${d.dateStr})`}
                                  >
                                    L
                                  </div>
                                ) : asgn ? (
                                  <div
                                    onClick={() => {
                                      if (isAdmin) {
                                        setManualModalConfig({
                                          mode: 'REPLACE',
                                          assignment: asgn,
                                          targetDate: d.dateStr,
                                          targetBrand: null,
                                          targetProcess: null
                                        });
                                        setIsManualModalOpen(true);
                                      }
                                    }}
                                    className="w-6 h-6 mx-auto rounded flex items-center justify-center bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/40 font-bold text-[10px] cursor-pointer hover:bg-[#10B981]/30"
                                    title={`${asgn.brand_name} - ${asgn.process_name}`}
                                  >
                                    ✓
                                  </div>
                                ) : (
                                  <div className="w-6 h-6 mx-auto rounded flex items-center justify-center bg-white/[0.02] text-[#4E4E50] text-[9px]">
                                    -
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          ) : viewMode === 'BRAND' ? (
            /* ========================================================================= */
            /* 3. BRAND VIEW (Grouped by Brand)                                         */
            /* ========================================================================= */
            <div className="space-y-6">
              {brands.map(brand => {
                const brandAssignments = filteredAssignments.filter(a => a.brand_id === brand.id);
                return (
                  <div key={brand.id} className="p-4 bg-[#1A1A1D] rounded-xl border border-white/10 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-white/5">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#FF4D6D]" />
                        <h4 className="font-extrabold text-sm text-white">{brand.name} ({brand.code})</h4>
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white/5 text-[#9CA3AF]">
                          {brand.operating_calendar}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#9CA3AF] font-mono">
                          {brandAssignments.length} shifts assigned
                        </span>
                        {isAdmin && (
                          <button
                            onClick={() => {
                              setManualModalConfig({
                                mode: 'ADD',
                                assignment: null,
                                targetDate: todayStr,
                                targetBrand: brand,
                                targetProcess: null
                              });
                              setIsManualModalOpen(true);
                            }}
                            className="px-2.5 py-1 bg-[#950740]/30 hover:bg-[#950740]/50 text-[#FF85A1] border border-[#950740]/50 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition"
                          >
                            <UserPlus className="w-3 h-3" />
                            + Assign to Brand
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                      {Array.from(new Set(brandAssignments.map(a => a.user_id))).map(uId => {
                        const userAssigns = brandAssignments.filter(a => a.user_id === uId);
                        const sample = userAssigns[0];
                        return (
                          <div key={uId} className="p-3 bg-[#222226] rounded-lg border border-white/5 text-xs">
                            <div className="font-semibold text-white">{sample?.employee_name || sample?.user_name}</div>
                            <div className="text-[10px] text-[#9CA3AF] mt-0.5">{sample?.process_name}</div>
                            <div className="text-[11px] font-bold text-[#10B981] mt-1">{userAssigns.length} shifts scheduled</div>
                          </div>
                        );
                      })}
                      {brandAssignments.length === 0 && (
                        <div className="col-span-full py-4 text-center text-xs text-neutral-500 italic">
                          No specialists assigned to {brand.name} yet. Use the + Assign button above.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : viewMode === 'PROCESS' ? (
            /* ========================================================================= */
            /* 4. PROCESS VIEW (Filtered by operational process)                         */
            /* ========================================================================= */
            <div className="space-y-4">
              {processes.map(proc => {
                const procAssignments = filteredAssignments.filter(a => a.process_id === proc.id || (a.process_name || '').toLowerCase() === (proc.name || '').toLowerCase());
                return (
                  <div key={proc.id} className="p-4 bg-[#1A1A1D] rounded-xl border border-white/10 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-white/5">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#FF4D6D]" />
                        <h4 className="font-extrabold text-sm text-white">{proc.name} ({proc.code})</h4>
                        <span className="text-[10px] text-[#9CA3AF]">{proc.description}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#9CA3AF] font-mono">{procAssignments.length} shifts assigned</span>
                        {isAdmin && (
                          <button
                            onClick={() => {
                              setManualModalConfig({
                                mode: 'ADD',
                                assignment: null,
                                targetDate: todayStr,
                                targetBrand: null,
                                targetProcess: proc
                              });
                              setIsManualModalOpen(true);
                            }}
                            className="px-2.5 py-1 bg-[#950740]/30 hover:bg-[#950740]/50 text-[#FF85A1] border border-[#950740]/50 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition"
                          >
                            <UserPlus className="w-3 h-3" />
                            + Assign to Process
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="text-[10px] text-[#9CA3AF] uppercase border-b border-white/5">
                            <th className="py-1 px-2">Date</th>
                            <th className="py-1 px-2">Brand</th>
                            <th className="py-1 px-2">Assigned Specialist</th>
                            <th className="py-1 px-2">Shift</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {procAssignments.slice(0, 10).map(a => (
                            <tr key={a.id} className="hover:bg-white/[0.02]">
                              <td className="py-1.5 px-2 text-white font-mono">{a.date}</td>
                              <td className="py-1.5 px-2 text-[#C5C5C8]">{a.brand_name}</td>
                              <td className="py-1.5 px-2 text-white font-semibold">{a.employee_name || a.user_name}</td>
                              <td className="py-1.5 px-2 text-[#9CA3AF]">{a.shift_type || 'STANDARD'}</td>
                            </tr>
                          ))}
                          {procAssignments.length === 0 && (
                            <tr>
                              <td colSpan={4} className="py-4 text-center text-xs text-neutral-500 italic">
                                No shifts assigned to this process yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* ========================================================================= */
            /* 5. POD VIEW (Grouped by Pod)                                              */
            /* ========================================================================= */
            <div className="space-y-6">
              {pods.map(pod => {
                const podAssignments = filteredAssignments.filter(a => a.pod_id === pod.id);
                return (
                  <div key={pod.id} className="p-4 bg-[#1A1A1D] rounded-xl border border-white/10 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-white/5">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#FF4D6D]" />
                        <h4 className="font-extrabold text-sm text-white">{pod.name} ({pod.code})</h4>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#9CA3AF] font-mono">{podAssignments.length} shifts allocated</span>
                        {isAdmin && (
                          <button
                            onClick={() => {
                              setManualModalConfig({
                                mode: 'ADD',
                                assignment: null,
                                targetDate: todayStr,
                                targetBrand: null,
                                targetProcess: null
                              });
                              setIsManualModalOpen(true);
                            }}
                            className="px-2.5 py-1 bg-[#950740]/30 hover:bg-[#950740]/50 text-[#FF85A1] border border-[#950740]/50 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition"
                          >
                            <UserPlus className="w-3 h-3" />
                            + Assign Specialist
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {Array.from(new Set(podAssignments.map(a => a.user_id))).map(uId => {
                        const uAssigns = podAssignments.filter(a => a.user_id === uId);
                        const sample = uAssigns[0];
                        return (
                          <div key={uId} className="p-3 bg-[#222226] rounded-xl border border-white/5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-white text-xs">{sample?.employee_name || sample?.user_name}</div>
                              <div className="text-[10px] text-[#9CA3AF]">{sample?.employee_id}</div>
                            </div>
                            <div className="text-right">
                              <span className="text-base font-extrabold text-[#10B981]">{uAssigns.length}</span>
                              <div className="text-[9px] text-[#9CA3AF] uppercase">Days</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODALS */}
      {/* 1. Manual Assignment / Replace / Add Modal */}
      <ManualAssignmentModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        rosterId={selectedRosterId}
        versionId={selectedVersionId}
        mode={manualModalConfig.mode}
        assignment={manualModalConfig.assignment}
        targetDate={manualModalConfig.targetDate}
        targetBrand={manualModalConfig.targetBrand}
        targetProcess={manualModalConfig.targetProcess}
        onAssignmentModified={() => {
          loadVersionData(selectedRosterId, selectedVersionId);
        }}
      />

      {/* 2. Version History & Comparison Modal */}
      <RosterVersionHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        rosterId={selectedRosterId}
        currentVersionId={selectedVersionId}
        onSelectVersion={(newVerId) => {
          setSelectedVersionId(newVerId);
          loadVersionData(selectedRosterId, newVerId);
        }}
      />

      {/* 3. Publish Roster Confirmation Modal */}
      <PublishRosterModal
        isOpen={isPublishModalOpen}
        onClose={() => setIsPublishModalOpen(false)}
        roster={activeRoster}
        versionId={selectedVersionId}
        conflicts={conflicts}
        onRosterPublished={(pubResult) => {
          loadRosterDetails(selectedRosterId, selectedVersionId);
        }}
      />
    </div>
  );
}


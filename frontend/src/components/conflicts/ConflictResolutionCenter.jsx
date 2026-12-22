import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  AlertCircle, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Calendar, 
  Users, 
  Building2, 
  Layers, 
  ArrowRightLeft, 
  UserPlus, 
  UserMinus, 
  Search, 
  Filter, 
  RefreshCw, 
  Check, 
  X, 
  Sparkles, 
  HelpCircle,
  ExternalLink
} from 'lucide-react';
import { rosterApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ManualAssignmentModal from '../roster/ManualAssignmentModal';
import GlowButton from '../common/GlowButton';

export default function ConflictResolutionCenter({ 
  initialRosterId = null,
  isPodLeadScoped = false,
  onNavigateToCalendar,
  onNavigateToLeaves 
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  // State
  const [rosters, setRosters] = useState([]);
  const [selectedRosterId, setSelectedRosterId] = useState(initialRosterId);
  const [versions, setVersions] = useState([]);
  const [selectedVersionId, setSelectedVersionId] = useState(null);

  // Conflicts state
  const [conflictsData, setConflictsData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [resolvingId, setResolvingId] = useState(null);

  // Filter tabs: 'ALL', 'CRITICAL', 'STAFFING', 'AVAILABILITY', 'ASSIGNMENT', 'CALENDAR'
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL', 'OPEN', 'RESOLVED', 'DISMISSED'
  const [search, setSearch] = useState('');

  // Manual Modal
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [modalConfig, setModalConfig] = useState({
    mode: 'REPLACE',
    assignment: null,
    targetDate: null,
    targetBrand: null,
    targetProcess: null
  });

  // Load available rosters
  useEffect(() => {
    loadRosters();
  }, []);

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
      console.error('Failed to load rosters for Conflict Center:', err);
    }
  };

  // Load versions when selectedRosterId changes
  useEffect(() => {
    if (selectedRosterId) {
      loadVersions(selectedRosterId);
    }
  }, [selectedRosterId]);

  const loadVersions = async (rosterId) => {
    try {
      const res = await rosterApi.getVersions(rosterId);
      if (res.data.success) {
        const vList = res.data.versions || [];
        setVersions(vList);
        if (vList.length > 0) {
          const activeVer = vList[0].id;
          setSelectedVersionId(activeVer);
          loadConflicts(rosterId, activeVer);
        }
      }
    } catch (err) {
      console.error('Failed to load versions for Conflict Center:', err);
    }
  };

  const loadConflicts = async (rosterId, versionId) => {
    setLoading(true);
    try {
      const res = await rosterApi.getConflicts(rosterId, { versionId });
      if (res.data.success) {
        setConflictsData(res.data);
      }
    } catch (err) {
      console.error('Failed to load conflicts:', err);
    } finally {
      setLoading(false);
    }
  };

  // Mark conflict as resolved
  const handleResolve = async (conflictId) => {
    if (!isAdmin) return;
    setResolvingId(conflictId);
    try {
      await rosterApi.resolveConflict(selectedRosterId, conflictId, {
        notes: `Manual resolution verified by ${user?.name || 'Administrator'}`
      });
      loadConflicts(selectedRosterId, selectedVersionId);
    } catch (err) {
      console.error('Failed to resolve conflict:', err);
    } finally {
      setResolvingId(null);
    }
  };

  // Mark warning as dismissed
  const handleDismiss = async (conflictId) => {
    if (!isAdmin) return;
    setResolvingId(conflictId);
    try {
      await rosterApi.dismissConflict(selectedRosterId, conflictId, {
        notes: `Warning acknowledged and dismissed by ${user?.name || 'Administrator'}`
      });
      loadConflicts(selectedRosterId, selectedVersionId);
    } catch (err) {
      console.error('Failed to dismiss warning:', err);
    } finally {
      setResolvingId(null);
    }
  };

  const allConflicts = conflictsData?.conflicts || [];

  const filteredConflicts = allConflicts.filter(c => {
    const matchesCategory = activeCategory === 'ALL' || c.category === activeCategory || (activeCategory === 'CRITICAL' && c.severity === 'CRITICAL');
    const matchesStatus = statusFilter === 'ALL' || (statusFilter === 'OPEN' ? (!c.status || c.status === 'OPEN') : c.status === statusFilter);
    const matchesSearch = 
      (c.employee_name && c.employee_name.toLowerCase().includes(search.toLowerCase())) ||
      (c.conflict_type && c.conflict_type.toLowerCase().includes(search.toLowerCase())) ||
      (c.description && c.description.toLowerCase().includes(search.toLowerCase())) ||
      (c.date && c.date.includes(search)) ||
      (c.brand_name && c.brand_name.toLowerCase().includes(search.toLowerCase()));
    return matchesCategory && matchesStatus && matchesSearch;
  });

  const getConflictBadge = (type) => {
    switch (type) {
      case 'LEAVE_OVERLAP':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/30">Leave Overlap</span>;
      case 'WEEKLY_OFF_OVERLAP':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#950740]/20 text-[#FF4D6D] border border-[#950740]/30">Weekly Off Overlap</span>;
      case 'COMPOFF_OVERLAP':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#8B5CF6]/20 text-[#A78BFA] border border-[#8B5CF6]/30">Comp-Off Overlap</span>;
      case 'DOUBLE_BOOKING':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/30">Double Booking</span>;
      case 'CLOSED_DAY_ASSIGNMENT':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6B7280]/20 text-[#9CA3AF] border border-[#6B7280]/30">Closed Day Duty</span>;
      case 'UNDERSTAFFED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">Staffing Shortage</span>;
      case 'PENDING_LEAVE_RISK':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">Pending Leave Risk</span>;
      case 'EXCESSIVE_CONSECUTIVE_DAYS':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">&gt;6 Consecutive Days</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white">{type}</span>;
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#202024] via-[#26262B] to-[#1A1A1D] border border-white/10 p-6 sm:p-8">
        <div className="absolute top-0 right-0 w-80 h-80 bg-[#EF4444]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EF4444]/20 border border-[#EF4444]/30 text-[#EF4444] text-xs font-semibold uppercase tracking-wider mb-3">
              <ShieldAlert className="w-3.5 h-3.5" />
              Operational Integrity & Human Control Center
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Conflict Resolution Center
            </h2>
            <p className="text-sm text-[#C5C5C8] mt-1 max-w-2xl leading-relaxed">
              Consolidated command center to audit, categorize, and resolve scheduling conflicts, leave collisions, and contractual SLA staffing shortages under strict authorization control.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Roster Selector */}
            <select
              value={selectedRosterId || ''}
              onChange={(e) => setSelectedRosterId(parseInt(e.target.value, 10))}
              className="bg-[#1A1A1D] border border-white/15 focus:border-[#EF4444] rounded-xl px-3.5 py-2 text-xs text-white font-semibold"
            >
              {rosters.map(r => (
                <option key={r.id} value={r.id}>
                  {r.code} • {r.month}
                </option>
              ))}
            </select>

            {/* Version Selector */}
            {versions.length > 0 && (
              <select
                value={selectedVersionId || ''}
                onChange={(e) => {
                  const vId = parseInt(e.target.value, 10);
                  setSelectedVersionId(vId);
                  loadConflicts(selectedRosterId, vId);
                }}
                className="bg-[#1A1A1D] border border-white/15 focus:border-[#EF4444] rounded-xl px-3 py-2 text-xs text-white font-bold"
              >
                {versions.map(v => (
                  <option key={v.id} value={v.id}>
                    Version {v.version_number} ({v.status})
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => loadConflicts(selectedRosterId, selectedVersionId)}
              disabled={loading}
              className="px-3.5 py-2 bg-[#2C2C30] hover:bg-[#343438] text-white rounded-xl text-xs font-semibold transition border border-white/10 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#FF4D6D]' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Conflict Grouping Categories (5 Categories per Part 3 Requirements) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'ALL', label: 'All Audited Findings', count: allConflicts.length },
          { id: 'CRITICAL', label: '1. Critical Blockers', count: conflictsData?.criticalCount || 0, color: 'text-[#EF4444]' },
          { id: 'STAFFING', label: '2. Staffing Warnings', count: conflictsData?.staffingCount || 0, color: 'text-[#F59E0B]' },
          { id: 'AVAILABILITY', label: '3. Availability Collisions', count: conflictsData?.availabilityCount || 0, color: 'text-[#3B82F6]' },
          { id: 'ASSIGNMENT', label: '4. Assignment Mappings', count: conflictsData?.assignmentCount || 0, color: 'text-[#A78BFA]' },
          { id: 'CALENDAR', label: '5. Operating Calendars', count: conflictsData?.calendarCount || 0, color: 'text-[#9CA3AF]' }
        ].map(cat => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeCategory === cat.id
                ? 'bg-[#950740] text-white shadow-md shadow-[#950740]/30'
                : 'text-[#9CA3AF] hover:text-white bg-[#222226] border border-white/5'
            }`}
          >
            <span>{cat.label}</span>
            <span className={`px-2 py-0.2 rounded-full text-[10px] font-black ${
              activeCategory === cat.id ? 'bg-white/20 text-white' : 'bg-white/5 text-[#9CA3AF]'
            }`}>
              {cat.count}
            </span>
          </button>
        ))}
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#222226] border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative flex-1 w-full sm:max-w-md">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="text"
            placeholder="Search by specialist, brand, violation type..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#EF4444] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs text-[#9CA3AF]">Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open Only</option>
            <option value="RESOLVED">Resolved Only</option>
            <option value="DISMISSED">Dismissed Warnings</option>
          </select>
        </div>
      </div>

      {/* Conflict Cards List */}
      {loading ? (
        <div className="py-20 text-center flex flex-col items-center justify-center gap-2 text-xs text-[#9CA3AF]">
          <RefreshCw className="w-5 h-5 animate-spin text-[#FF4D6D]" />
          Auditing constraint ledger...
        </div>
      ) : filteredConflicts.length === 0 ? (
        <div className="p-12 text-center bg-[#222226] border border-white/10 rounded-2xl text-xs text-[#9CA3AF] space-y-2">
          <CheckCircle2 className="w-8 h-8 text-[#10B981] mx-auto" />
          <div className="font-bold text-white text-sm">Clean Audit! Zero Conflicts Found</div>
          <p>No conflicts match your current filter and search parameters.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredConflicts.map((c) => {
            const isCritical = c.severity === 'CRITICAL';
            const isResolved = c.status === 'RESOLVED';
            const isDismissed = c.status === 'DISMISSED';

            return (
              <div
                key={c.id}
                className={`p-5 rounded-2xl border transition space-y-4 ${
                  isResolved
                    ? 'bg-[#1A1A1D]/80 border-[#10B981]/30 opacity-75'
                    : isDismissed
                      ? 'bg-[#1A1A1D]/80 border-white/10 opacity-70'
                      : isCritical
                        ? 'bg-[#222226] border-[#EF4444]/40 hover:border-[#EF4444]'
                        : 'bg-[#222226] border-[#F59E0B]/30 hover:border-[#F59E0B]'
                }`}
              >
                {/* Conflict Header */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Severity Badge */}
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      isCritical
                        ? 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/40'
                        : 'bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/40'
                    }`}>
                      {isCritical ? <AlertCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                      {c.severity}
                    </span>

                    {/* Conflict Type Badge */}
                    {getConflictBadge(c.conflict_type)}

                    {/* Status Badge */}
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isResolved
                        ? 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30'
                        : isDismissed
                          ? 'bg-[#6B7280]/20 text-[#9CA3AF] border border-[#6B7280]/30'
                          : 'bg-[#EF4444]/10 text-[#FF85A1]'
                    }`}>
                      Status: {c.status || 'OPEN'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono text-[#9CA3AF]">
                    <Calendar className="w-3.5 h-3.5 text-[#FF4D6D]" />
                    <span>{c.date}</span>
                  </div>
                </div>

                {/* Conflict Body */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {/* Subject Details */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Impacted Subject</span>
                    <div className="font-semibold text-white">
                      {c.employee_name ? `${c.employee_name} (${c.employee_id})` : 'Queue Capacity / Headcount'}
                    </div>
                    <div className="text-[11px] text-[#C5C5C8]">
                      {c.brand_name || 'Brand SLA'} • {c.process_name || 'Operational Queue'}
                    </div>
                  </div>

                  {/* Finding Description */}
                  <div className="space-y-1 md:col-span-2">
                    <span className="text-[10px] font-bold text-[#9CA3AF] uppercase">Audit Finding</span>
                    <p className="text-white leading-relaxed">{c.description}</p>
                    {c.resolution_notes && (
                      <p className="text-[11px] text-[#10B981] italic">Note: {c.resolution_notes}</p>
                    )}
                  </div>
                </div>

                {/* Suggested Resolution Box */}
                <div className="p-3 bg-[#1A1A1D] rounded-xl border border-white/10 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5 text-xs text-[#C5C5C8]">
                    <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-white uppercase text-[10px] tracking-wider block mb-0.5">
                        Recommended Resolution:
                      </span>
                      {c.suggested_resolution}
                    </div>
                  </div>

                  {/* Action Buttons for Authorized Admin */}
                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* Action: Replace Specialist */}
                      {c.user_id && (
                        <button
                          onClick={() => {
                            setModalConfig({
                              mode: 'REPLACE',
                              assignment: {
                                id: c.assignment_id || c.id,
                                user_id: c.user_id,
                                user_name: c.employee_name,
                                date: c.date,
                                brand_id: c.brand_id,
                                brand_name: c.brand_name,
                                process_id: c.process_id,
                                process_name: c.process_name
                              },
                              targetDate: c.date,
                              targetBrand: { id: c.brand_id, name: c.brand_name },
                              targetProcess: { id: c.process_id, name: c.process_name }
                            });
                            setIsManualModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 bg-[#2C2C30] hover:bg-[#950740] text-white rounded-lg text-xs font-semibold transition border border-white/10 flex items-center gap-1"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          Swap Specialist
                        </button>
                      )}

                      {/* Action: Assign to Gap */}
                      {c.conflict_type === 'UNDERSTAFFED' && (
                        <button
                          onClick={() => {
                            setModalConfig({
                              mode: 'ADD',
                              assignment: null,
                              targetDate: c.date,
                              targetBrand: { id: c.brand_id, name: c.brand_name },
                              targetProcess: { id: c.process_id, name: c.process_name }
                            });
                            setIsManualModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 bg-[#2C2C30] hover:bg-[#10B981] text-white rounded-lg text-xs font-semibold transition border border-white/10 flex items-center gap-1"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Add Staff
                        </button>
                      )}

                      {/* Action: Mark Resolved */}
                      {!isResolved && (
                        <button
                          onClick={() => handleResolve(c.id)}
                          disabled={resolvingId === c.id}
                          className="px-2.5 py-1.5 bg-[#10B981]/20 hover:bg-[#10B981]/30 text-[#10B981] border border-[#10B981]/40 rounded-lg text-xs font-semibold transition flex items-center gap-1 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark Resolved
                        </button>
                      )}

                      {/* Action: Dismiss Warning */}
                      {!isCritical && !isDismissed && (
                        <button
                          onClick={() => handleDismiss(c.id)}
                          disabled={resolvingId === c.id}
                          className="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-[#9CA3AF] hover:text-white border border-white/10 rounded-lg text-xs font-semibold transition flex items-center gap-1 disabled:opacity-50"
                        >
                          <X className="w-3.5 h-3.5" />
                          Dismiss
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Manual Assignment Modal for Swap / Replace / Add */}
      <ManualAssignmentModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        rosterId={selectedRosterId}
        versionId={selectedVersionId}
        mode={modalConfig.mode}
        assignment={modalConfig.assignment}
        targetDate={modalConfig.targetDate}
        targetBrand={modalConfig.targetBrand}
        targetProcess={modalConfig.targetProcess}
        onAssignmentModified={() => {
          loadConflicts(selectedRosterId, selectedVersionId);
        }}
      />
    </div>
  );
}


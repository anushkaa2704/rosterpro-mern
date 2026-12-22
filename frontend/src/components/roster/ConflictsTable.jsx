import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, ShieldCheck, Search, Filter, Wrench } from 'lucide-react';

export default function ConflictsTable({ conflicts = [], onResolveConflict, isAdmin = false }) {
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const criticalCount = conflicts.filter(c => c.severity === 'CRITICAL').length;
  const warningCount = conflicts.filter(c => c.severity === 'WARNING').length;

  const filteredConflicts = conflicts.filter(c => {
    const matchesSeverity = severityFilter === 'ALL' || c.severity === severityFilter;
    const matchesSearch = 
      (c.date && c.date.includes(search)) ||
      (c.user_name && c.user_name.toLowerCase().includes(search.toLowerCase())) ||
      (c.conflict_type && c.conflict_type.toLowerCase().includes(search.toLowerCase())) ||
      (c.description && c.description.toLowerCase().includes(search.toLowerCase()));
    return matchesSeverity && matchesSearch;
  });

  const getConflictTypeBadge = (type) => {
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
      case 'EXCESSIVE_CONSECUTIVE_DAYS':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">&gt;6 Consecutive Days</span>;
      case 'PENDING_LEAVE_RISK':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">Pending Leave Risk</span>;
      case 'UNDERSTAFFED':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">Understaffed Gap</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white">{type}</span>;
    }
  };

  return (
    <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#EF4444]" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">
              Constraint & Integrity Audit Ledger
            </h3>
            <div className="flex items-center gap-1.5 ml-2">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                criticalCount > 0 
                  ? 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/30 animate-pulse' 
                  : 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30'
              }`}>
                {criticalCount} Critical Blockers
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">
                {warningCount} Warnings
              </span>
            </div>
          </div>
          <p className="text-xs text-[#9CA3AF] mt-0.5">
            Hard constraints strictly prohibit roster publication. Warnings reflect soft optimization opportunities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Search */}
          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              placeholder="Search conflicts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#EF4444] focus:outline-none rounded-xl pl-8 pr-3 py-1.5 text-xs text-white"
            />
          </div>

          {/* Severity Filter */}
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="bg-[#1A1A1D] border border-white/15 focus:border-[#EF4444] focus:outline-none rounded-xl px-3 py-1.5 text-xs text-white"
          >
            <option value="ALL">All Severities ({conflicts.length})</option>
            <option value="CRITICAL">Critical Only ({criticalCount})</option>
            <option value="WARNING">Warnings Only ({warningCount})</option>
          </select>
        </div>
      </div>

      {/* Conflicts List/Table */}
      {filteredConflicts.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#9CA3AF]">
          {conflicts.length === 0 ? (
            <div className="space-y-2">
              <ShieldCheck className="w-8 h-8 text-[#10B981] mx-auto" />
              <div className="font-semibold text-white">Zero Hard Violations or Warnings!</div>
              <div>This roster version is 100% compliant with all organizational constraints.</div>
            </div>
          ) : (
            'No conflicts match your search criteria.'
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF] bg-[#1A1A1D]/50">
                <th className="py-2.5 px-3">Severity</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Specialist</th>
                <th className="py-2.5 px-3">Constraint Rule</th>
                <th className="py-2.5 px-3">Detailed Audit Finding</th>
                {isAdmin && <th className="py-2.5 px-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredConflicts.map((c, index) => (
                <tr key={c.id || index} className="hover:bg-white/[0.02] transition">
                  <td className="py-3 px-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                      c.severity === 'CRITICAL'
                        ? 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/40'
                        : 'bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/40'
                    }`}>
                      {c.severity === 'CRITICAL' ? (
                        <>
                          <AlertCircle className="w-3 h-3" />
                          CRITICAL
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3 h-3" />
                          WARNING
                        </>
                      )}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap font-semibold text-white">
                    {c.date}
                  </td>
                  <td className="py-3 px-3">
                    {c.user_name ? (
                      <div>
                        <div className="font-semibold text-white">{c.user_name}</div>
                        <div className="text-[10px] text-[#9CA3AF]">{c.employee_id}</div>
                      </div>
                    ) : (
                      <span className="text-[#9CA3AF] italic">N/A (Process Level)</span>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {getConflictTypeBadge(c.conflict_type)}
                  </td>
                  <td className="py-3 px-3 text-[#C5C5C8] leading-relaxed max-w-md">
                    {c.description}
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => onResolveConflict && onResolveConflict(c)}
                        className="px-2.5 py-1 bg-[#2C2C30] hover:bg-[#950740] text-white rounded-lg text-[11px] font-medium transition inline-flex items-center gap-1 border border-white/10"
                      >
                        <Wrench className="w-3 h-3" />
                        Resolve
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


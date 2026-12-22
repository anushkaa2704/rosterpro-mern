import React, { useState } from 'react';
import { AlertTriangle, Lightbulb, Search, Filter, Plus, ArrowRight, ShieldAlert } from 'lucide-react';
import { getTodayStr } from '../../lib/utils';

export default function CoverageGapsTable({ gaps = [], onQuickAssign, isAdmin = false }) {
  const [search, setSearch] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [timeframe, setTimeframe] = useState('ACTIVE'); // 'ACTIVE' (from today) | 'ALL'

  const TODAY_STR = getTodayStr();

  // Extract unique brands for filter
  const brands = Array.from(new Set(gaps.map(g => g.brand_name).filter(Boolean)));

  const filteredGaps = gaps.filter(g => {
    if (timeframe === 'ACTIVE' && g.date && g.date < TODAY_STR) {
      return false;
    }
    const matchesSearch = 
      (g.date && g.date.includes(search)) ||
      (g.brand_name && g.brand_name.toLowerCase().includes(search.toLowerCase())) ||
      (g.process_name && g.process_name.toLowerCase().includes(search.toLowerCase())) ||
      (g.recommendation && g.recommendation.toLowerCase().includes(search.toLowerCase()));
    const matchesBrand = selectedBrand === 'ALL' || g.brand_name === selectedBrand;
    return matchesSearch && matchesBrand;
  });

  return (
    <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-white">
              Coverage Gaps & Shortage Ledger
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">
              {filteredGaps.length} {timeframe === 'ACTIVE' ? 'Actionable Slots (Nov 21+)' : 'Total Month Slots'}
            </span>
          </div>
          <p className="text-xs text-[#9CA3AF] mt-0.5">
            Operational combinations where assigned specialist headcount fell below contract minimum staffing SLA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Timeframe Toggle */}
          <div className="flex items-center gap-1 bg-[#1A1A1D] border border-white/10 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setTimeframe('ACTIVE')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                timeframe === 'ACTIVE' 
                  ? 'bg-[#950740] text-white shadow' 
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Upcoming (Nov 21+)
            </button>
            <button
              type="button"
              onClick={() => setTimeframe('ALL')}
              className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                timeframe === 'ALL' 
                  ? 'bg-[#950740] text-white shadow' 
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              All ({gaps.length})
            </button>
          </div>

          {/* Search */}
          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              placeholder="Search gaps..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#F59E0B] focus:outline-none rounded-xl pl-8 pr-3 py-1.5 text-xs text-white"
            />
          </div>

          {/* Brand Filter */}
          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            className="bg-[#1A1A1D] border border-white/15 focus:border-[#F59E0B] focus:outline-none rounded-xl px-3 py-1.5 text-xs text-white"
          >
            <option value="ALL">All Brands ({brands.length})</option>
            {brands.map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {filteredGaps.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#9CA3AF]">
          {gaps.length === 0 
            ? '🎉 Excellent! No coverage gaps detected in this roster version. All minimum staffing requirements are 100% satisfied.' 
            : 'No coverage gaps match your search filter.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF] bg-[#1A1A1D]/50">
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Brand & SLA Process</th>
                <th className="py-2.5 px-3 text-center">Required</th>
                <th className="py-2.5 px-3 text-center">Assigned</th>
                <th className="py-2.5 px-3 text-center">Shortage</th>
                <th className="py-2.5 px-3">Operational Reason</th>
                <th className="py-2.5 px-3">Actionable Recommendation</th>
                {isAdmin && <th className="py-2.5 px-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredGaps.map((gap, index) => {
                const dateObj = new Date(gap.date + 'T00:00:00');
                const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
                return (
                  <tr key={gap.id || index} className="hover:bg-white/[0.02] transition">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-semibold text-white">{gap.date}</div>
                      <div className="text-[10px] text-[#9CA3AF]">{dayName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{gap.brand_name || `Brand #${gap.brand_id}`}</div>
                      <div className="text-[10px] text-[#FF4D6D]">{gap.process_name || `Process #${gap.process_id}`}</div>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-white">
                      {gap.required_staffing}
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-[#F59E0B]">
                      {gap.assigned_staffing}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/30">
                        -{gap.shortage}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#C5C5C8] max-w-xs leading-relaxed">
                      {gap.reason || 'Insufficient eligible active specialists.'}
                    </td>
                    <td className="py-3 px-3 max-w-sm">
                      <div className="flex items-start gap-1.5 text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/20 p-2 rounded-lg text-[11px] leading-relaxed">
                        <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#10B981]" />
                        <span>{gap.recommendation || 'Consider adding a cross-trained specialist.'}</span>
                      </div>
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => onQuickAssign && onQuickAssign(gap)}
                          className="px-2.5 py-1 bg-[#2C2C30] hover:bg-[#950740] text-white hover:text-white rounded-lg text-[11px] font-medium transition inline-flex items-center gap-1 border border-white/10"
                        >
                          <Plus className="w-3 h-3" />
                          Assign Staff
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


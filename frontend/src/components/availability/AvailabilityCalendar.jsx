import React, { useState, useEffect } from 'react';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Filter, 
  User, 
  Clock, 
  AlertCircle, 
  CheckCircle, 
  Info,
  Layers,
  Sparkles,
  RefreshCw,
  Eye
} from 'lucide-react';
import { availabilityApi } from '../../services/api';

const STATUS_CONFIG = {
  AVAILABLE: {
    label: 'Available',
    badge: 'bg-emerald-950/60 text-emerald-400 border border-emerald-700/50',
    indicator: 'bg-emerald-500',
    short: 'AV'
  },
  WEEKLY_OFF: {
    label: 'Weekly Off',
    badge: 'bg-indigo-950/60 text-indigo-400 border border-indigo-700/50',
    indicator: 'bg-indigo-500',
    short: 'WO'
  },
  APPROVED_LEAVE: {
    label: 'Approved Leave',
    badge: 'bg-amber-950/60 text-amber-400 border border-amber-700/50',
    indicator: 'bg-amber-500',
    short: 'LV'
  },
  COMP_OFF: {
    label: 'Comp-Off',
    badge: 'bg-cyan-950/60 text-cyan-400 border border-cyan-700/50',
    indicator: 'bg-cyan-400',
    short: 'CO'
  },
  RESTRICTED: {
    label: 'Restricted',
    badge: 'bg-yellow-950/60 text-yellow-400 border border-yellow-700/50',
    indicator: 'bg-yellow-500',
    short: 'RS'
  },
  UNAVAILABLE: {
    label: 'Unavailable',
    badge: 'bg-rose-950/60 text-rose-400 border border-rose-700/50',
    indicator: 'bg-rose-500',
    short: 'UA'
  }
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function AvailabilityCalendar({ pods = [], brands = [], currentUser = null }) {
  const today = new Date();
  const [selectedYear, setSelectedYear] = useState(today.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(today.getMonth() + 1);
  const [selectedPod, setSelectedPod] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [loading, setLoading] = useState(false);
  const [matrixData, setMatrixData] = useState([]);
  const [totalDays, setTotalDays] = useState(30);
  const [selectedCell, setSelectedCell] = useState(null);

  const fetchMatrix = async () => {
    setLoading(true);
    try {
      const res = await availabilityApi.getMatrix(
        selectedYear,
        selectedMonth,
        selectedPod || undefined,
        selectedBrand || undefined
      );
      if (res.data?.success) {
        setMatrixData(res.data.matrix || []);
        setTotalDays(res.data.totalDays || 30);
      }
    } catch (err) {
      console.error('Failed to fetch availability matrix:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatrix();
  }, [selectedYear, selectedMonth, selectedPod, selectedBrand]);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear(y => y - 1);
    } else {
      setSelectedMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear(y => y + 1);
    } else {
      setSelectedMonth(m => m + 1);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls Card */}
      <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-5 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-[#8F2232]/20 border border-[#C3073F]/30 text-[#C3073F]">
                <CalendarIcon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white tracking-wide">Workforce Availability Matrix</h2>
                <p className="text-xs text-neutral-400">
                  Pre-computed availability resolution across 6 distinct categories with conflict detection
                </p>
              </div>
            </div>
          </div>

          {/* Month Navigator */}
          <div className="flex items-center gap-2 bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg p-1.5 self-start md:self-auto">
            <button 
              onClick={handlePrevMonth}
              className="p-1.5 hover:bg-[#4E4E50]/30 rounded text-neutral-300 hover:text-white transition"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold text-white px-3 min-w-[140px] text-center">
              {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
            </span>
            <button 
              onClick={handleNextMonth}
              className="p-1.5 hover:bg-[#4E4E50]/30 rounded text-neutral-300 hover:text-white transition"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filters Bar */}
        <div className="mt-5 pt-4 border-t border-[#4E4E50]/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Pod filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-400 font-medium">Pod:</span>
              <select 
                value={selectedPod} 
                onChange={(e) => setSelectedPod(e.target.value)}
                className="bg-[#1A1A1D] border border-[#4E4E50]/50 text-xs text-white rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#C3073F]"
              >
                <option value="">All Pods</option>
                {pods.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            {/* Brand filter */}
            {brands.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-neutral-400 font-medium">Brand:</span>
                <select 
                  value={selectedBrand} 
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="bg-[#1A1A1D] border border-[#4E4E50]/50 text-xs text-white rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#C3073F]"
                >
                  <option value="">All Brands</option>
                  {brands.map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={fetchMatrix}
              className="p-1.5 bg-[#1A1A1D] hover:bg-[#4E4E50]/30 border border-[#4E4E50]/50 text-neutral-300 hover:text-white rounded-lg transition"
              title="Refresh Matrix"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {Object.entries(STATUS_CONFIG).map(([key, config]) => (
              <div key={key} className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-sm ${config.indicator}`} />
                <span className="text-neutral-400 text-[11px]">{config.label}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5 pl-2 border-l border-[#4E4E50]/40">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-amber-400/30 animate-pulse" />
              <span className="text-amber-400 text-[11px]">Pending Request</span>
            </div>
          </div>
        </div>
      </div>

      {/* Matrix Table */}
      <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto max-h-[650px] relative">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#1A1A1D] border-b border-[#4E4E50]/50 sticky top-0 z-20">
                <th className="p-3 font-semibold text-neutral-300 min-w-[200px] sticky left-0 bg-[#1A1A1D] z-30 shadow-[2px_0_5px_rgba(0,0,0,0.4)]">
                  Employee / Pod
                </th>
                {Array.from({ length: totalDays }, (_, i) => i + 1).map(day => {
                  const dateObj = new Date(selectedYear, selectedMonth - 1, day);
                  const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
                  const dayName = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][dateObj.getDay()];
                  return (
                    <th 
                      key={day} 
                      className={`p-1.5 text-center font-medium min-w-[34px] border-l border-[#4E4E50]/20 ${
                        isWeekend ? 'bg-neutral-900/60 text-[#C3073F]' : 'text-neutral-400'
                      }`}
                    >
                      <div className="text-[10px] uppercase font-bold">{dayName}</div>
                      <div className="text-xs font-semibold text-white">{day}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4E4E50]/20">
              {loading ? (
                <tr>
                  <td colSpan={totalDays + 1} className="p-12 text-center text-neutral-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-[#C3073F]" />
                      <span>Computing workforce availability rules and schedules...</span>
                    </div>
                  </td>
                </tr>
              ) : matrixData.length === 0 ? (
                <tr>
                  <td colSpan={totalDays + 1} className="p-12 text-center text-neutral-500">
                    No active employees found matching the selected pod / brand filters.
                  </td>
                </tr>
              ) : (
                matrixData.map(({ employee, schedule }) => (
                  <tr key={employee.id} className="hover:bg-white/[0.02] transition-colors">
                    {/* Employee Fixed Column */}
                    <td className="p-2.5 sticky left-0 bg-[#121214] z-10 shadow-[2px_0_5px_rgba(0,0,0,0.4)] border-r border-[#4E4E50]/30">
                      <div className="font-medium text-white truncate max-w-[190px]">{employee.name}</div>
                      <div className="text-[11px] text-neutral-400 flex items-center gap-1.5">
                        <span className="text-neutral-500">{employee.employee_id}</span>
                        {employee.pod_name && (
                          <span className="text-[10px] px-1.5 py-0.2 bg-[#4E4E50]/30 rounded text-neutral-300 truncate max-w-[100px]">
                            {employee.pod_name}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Days Cells */}
                    {schedule.map((slot) => {
                      const cfg = STATUS_CONFIG[slot.status] || STATUS_CONFIG.AVAILABLE;
                      return (
                        <td 
                          key={slot.date} 
                          onClick={() => setSelectedCell({ employee, slot })}
                          className="p-1 text-center border-l border-[#4E4E50]/20 cursor-pointer hover:ring-1 hover:ring-[#C3073F] transition-all relative group"
                        >
                          <div 
                            className={`w-7 h-7 mx-auto rounded flex items-center justify-center text-[10px] font-bold transition-transform group-hover:scale-105 ${cfg.badge}`}
                          >
                            {cfg.short}
                            {/* Pending Leave Indicator Flag */}
                            {slot.hasPendingLeave && (
                              <span 
                                className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-[#121214] shadow"
                                title="Pending leave request exists"
                              />
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Cell Detail Modal */}
      {selectedCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-[#4E4E50]/60 rounded-xl p-6 max-w-md w-full shadow-2xl relative">
            <div className="flex items-start justify-between border-b border-[#4E4E50]/30 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">{selectedCell.employee.name}</h3>
                <p className="text-xs text-neutral-400">
                  {selectedCell.employee.employee_id} • {selectedCell.employee.pod_name || 'Organization Member'}
                </p>
              </div>
              <button 
                onClick={() => setSelectedCell(null)}
                className="text-neutral-400 hover:text-white text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-400">Date:</span>
                <span className="font-semibold text-white">{selectedCell.slot.date}</span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-400">Computed Status:</span>
                <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${STATUS_CONFIG[selectedCell.slot.status]?.badge}`}>
                  {STATUS_CONFIG[selectedCell.slot.status]?.label || selectedCell.slot.status}
                </span>
              </div>

              <div className="text-xs">
                <span className="text-neutral-400 block mb-1">Resolution Reason:</span>
                <div className="bg-[#1A1A1D] border border-[#4E4E50]/30 rounded-lg p-2.5 text-neutral-300">
                  {selectedCell.slot.reason}
                </div>
              </div>

              {selectedCell.slot.hasPendingLeave && (
                <div className="p-3 bg-amber-950/40 border border-amber-800/40 rounded-lg text-xs text-amber-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
                  <div>
                    <span className="font-semibold block">Pending Leave Flag</span>
                    Employee has submitted a leave request covering this date. Per policy, pending requests do not automatically mark employees unavailable until approved.
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 pt-3 border-t border-[#4E4E50]/30 flex justify-end">
              <button
                onClick={() => setSelectedCell(null)}
                className="px-4 py-1.5 bg-[#4E4E50]/40 hover:bg-[#4E4E50]/60 text-white text-xs font-semibold rounded-lg transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


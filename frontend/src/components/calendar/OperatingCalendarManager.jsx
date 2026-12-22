import React, { useState, useEffect } from 'react';
import { brandApi, calendarApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { 
  Calendar as CalendarIcon, 
  Clock, 
  Users, 
  Building2, 
  Layers, 
  Plus, 
  Trash2, 
  Edit2, 
  Check, 
  X, 
  AlertCircle, 
  CheckCircle2, 
  ChevronLeft, 
  ChevronRight, 
  Sparkles, 
  Sun, 
  Moon, 
  Coffee,
  AlertTriangle,
  Flame,
  Info
} from 'lucide-react';

const DAY_LABELS = [
  { index: 0, label: 'Sunday' },
  { index: 1, label: 'Monday' },
  { index: 2, label: 'Tuesday' },
  { index: 3, label: 'Wednesday' },
  { index: 4, label: 'Thursday' },
  { index: 5, label: 'Friday' },
  { index: 6, label: 'Saturday' }
];

export default function OperatingCalendarManager({ initialBrandProcessId = null }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  // Selection state
  const [brands, setBrands] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [brandProcesses, setBrandProcesses] = useState([]);
  const [selectedProcessId, setSelectedProcessId] = useState('');

  // Calendar configuration state
  const [calendarData, setCalendarData] = useState(null);
  const [weeklySchedule, setWeeklySchedule] = useState([]);
  const [staffing, setStaffing] = useState({
    min_staffing: 1,
    target_staffing: 2,
    max_staffing: '',
    continuous_coverage: false
  });
  const [loading, setLoading] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Preview state
  const [previewMonth, setPreviewMonth] = useState('2026-11');
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Active sub-view: 'weekly' | 'preview' | 'holidays' | 'overrides'
  const [calendarTab, setCalendarTab] = useState('preview');

  // Modal: Add Holiday
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);
  const [holidayForm, setHolidayForm] = useState({
    name: '',
    holiday_date: '',
    is_closed: true,
    open_time: '09:00',
    close_time: '18:00',
    required_staffing: 0,
    description: '',
    scope: 'PROCESS'
  });

  // Modal: Add Override
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [overrideForm, setOverrideForm] = useState({
    override_date: '',
    override_type: 'WORKING_SUNDAY',
    is_open: true,
    open_time: '09:00',
    close_time: '18:00',
    required_staffing: 2,
    reason: ''
  });

  // Toast
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // 1. Initial Load: Brands & Brand-Processes
  useEffect(() => {
    async function loadBrandsAndSelection() {
      try {
        setLoading(true);
        const res = await brandApi.getBrands({ limit: 100 });
        if (res.data.success && res.data.brands.length > 0) {
          setBrands(res.data.brands);

          if (initialBrandProcessId) {
            // Find which brand contains this process
            setSelectedProcessId(String(initialBrandProcessId));
          } else {
            // Default to first brand
            const firstBrand = res.data.brands[0];
            setSelectedBrandId(String(firstBrand.id));
            await loadProcessesForBrand(firstBrand.id);
          }
        }
      } catch (err) {
        console.error('[OperatingCalendarManager] Load error:', err);
      } finally {
        setLoading(false);
      }
    }
    loadBrandsAndSelection();
  }, [initialBrandProcessId]);

  const loadProcessesForBrand = async (brandId) => {
    try {
      const res = await brandApi.getBrandProcesses(brandId);
      if (res.data.success && res.data.processes.length > 0) {
        setBrandProcesses(res.data.processes);
        setSelectedProcessId(String(res.data.processes[0].brand_process_id || res.data.processes[0].id));
      } else {
        setBrandProcesses([]);
        setSelectedProcessId('');
        setCalendarData(null);
      }
    } catch (err) {
      console.error('[OperatingCalendarManager] Process error:', err);
    }
  };

  const handleBrandChange = async (brandId) => {
    setSelectedBrandId(brandId);
    await loadProcessesForBrand(brandId);
  };

  // 2. Fetch Calendar Configuration when selectedProcessId changes
  const fetchCalendar = async () => {
    if (!selectedProcessId) return;
    setLoading(true);
    try {
      const res = await calendarApi.getCalendar(selectedProcessId, selectedBrandId || undefined);
      if (res.data.success) {
        setCalendarData(res.data);
        setWeeklySchedule(res.data.weeklySchedule || []);
        setStaffing({
          min_staffing: res.data.brandProcess.min_staffing,
          target_staffing: res.data.brandProcess.target_staffing,
          max_staffing: res.data.brandProcess.max_staffing || '',
          continuous_coverage: Boolean(res.data.brandProcess.continuous_coverage)
        });
      }
    } catch (err) {
      console.error('[OperatingCalendarManager] Fetch error:', err);
      showToast('Failed to load operating calendar.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedProcessId) {
      fetchCalendar();
      fetchPreview();
    }
  }, [selectedProcessId]);

  // 3. Fetch Monthly Preview
  const fetchPreview = async (monthToUse = previewMonth) => {
    if (!selectedProcessId) return;
    setPreviewLoading(true);
    try {
      const res = await calendarApi.getCalendarPreview(selectedProcessId, monthToUse, selectedBrandId || undefined);
      if (res.data.success) {
        setPreviewData(res.data);
      }
    } catch (err) {
      console.error('[OperatingCalendarManager] Preview error:', err);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleMonthChange = (direction) => {
    const [year, month] = previewMonth.split('-').map(Number);
    let newYear = year;
    let newMonth = direction === 'next' ? month + 1 : month - 1;
    if (newMonth > 12) {
      newYear++;
      newMonth = 1;
    } else if (newMonth < 1) {
      newYear--;
      newMonth = 12;
    }
    const formatted = `${newYear}-${String(newMonth).padStart(2, '0')}`;
    setPreviewMonth(formatted);
    fetchPreview(formatted);
  };

  // 4. Update Weekly Schedule handler
  const handleWeeklyDayChange = (dayIndex, field, value) => {
    setWeeklySchedule(prev => prev.map(day => {
      if (day.day_of_week === dayIndex) {
        return { ...day, [field]: value };
      }
      return day;
    }));
  };

  const handleSaveWeeklySchedule = async () => {
    if (!isAdmin) return;

    // Validate staffing
    const minStaff = parseInt(staffing.min_staffing, 10);
    const tgtStaff = parseInt(staffing.target_staffing, 10);
    const maxStaff = staffing.max_staffing ? parseInt(staffing.max_staffing, 10) : null;

    if (tgtStaff < minStaff) {
      showToast('Target staffing cannot be less than minimum staffing.', 'error');
      return;
    }
    if (maxStaff !== null && (maxStaff < tgtStaff || minStaff > maxStaff)) {
      showToast('Maximum staffing cannot be less than target or minimum staffing.', 'error');
      return;
    }

    setSavingSchedule(true);
    try {
      const res = await calendarApi.updateWeeklySchedule(selectedProcessId, {
        schedule: weeklySchedule,
        staffing: {
          min_staffing: minStaff,
          target_staffing: tgtStaff,
          max_staffing: maxStaff,
          continuous_coverage: staffing.continuous_coverage ? 1 : 0
        }
      }, selectedBrandId || undefined);

      if (res.data.success) {
        showToast('Weekly operating schedule & staffing rules saved.', 'success');
        fetchCalendar();
        fetchPreview();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save weekly schedule.', 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  // 5. Holiday Actions
  const handleAddHoliday = async (e) => {
    e.preventDefault();
    if (!holidayForm.name.trim() || !holidayForm.holiday_date) {
      showToast('Please provide holiday name and date.', 'error');
      return;
    }
    try {
      const res = await calendarApi.addHoliday(selectedProcessId, holidayForm, selectedBrandId || undefined);
      if (res.data.success) {
        showToast(res.data.message, 'success');
        setIsHolidayModalOpen(false);
        setHolidayForm({
          name: '',
          holiday_date: '',
          is_closed: true,
          open_time: '09:00',
          close_time: '18:00',
          required_staffing: 0,
          description: '',
          scope: 'PROCESS'
        });
        fetchCalendar();
        fetchPreview();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add holiday.', 'error');
    }
  };

  const handleDeleteHoliday = async (holidayId) => {
    try {
      const res = await calendarApi.deleteHoliday(selectedProcessId, holidayId);
      if (res.data.success) {
        showToast(res.data.message, 'success');
        fetchCalendar();
        fetchPreview();
      }
    } catch (err) {
      showToast('Failed to remove holiday.', 'error');
    }
  };

  // 6. Override Actions
  const handleAddOverride = async (e) => {
    e.preventDefault();
    if (!overrideForm.override_date) {
      showToast('Please specify the date for this override.', 'error');
      return;
    }
    try {
      const res = await calendarApi.addOverride(selectedProcessId, overrideForm, selectedBrandId || undefined);
      if (res.data.success) {
        showToast(res.data.message, 'success');
        setIsOverrideModalOpen(false);
        setOverrideForm({
          override_date: '',
          override_type: 'WORKING_SUNDAY',
          is_open: true,
          open_time: '09:00',
          close_time: '18:00',
          required_staffing: 2,
          reason: ''
        });
        fetchCalendar();
        fetchPreview();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to add date override.', 'error');
    }
  };

  const handleDeleteOverride = async (overrideId) => {
    try {
      const res = await calendarApi.deleteOverride(selectedProcessId, overrideId);
      if (res.data.success) {
        showToast(res.data.message, 'success');
        fetchCalendar();
        fetchPreview();
      }
    } catch (err) {
      showToast('Failed to remove override.', 'error');
    }
  };

  const bp = calendarData?.brandProcess;

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toast && (
        <div className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold ${
          toast.type === 'success' 
            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300' 
            : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
        }`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-white/60 hover:text-white">✕</button>
        </div>
      )}

      {/* Target Brand & Process Cascading Selector Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#222226] border border-white/10">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          {/* Brand Selector */}
          <div className="flex items-center gap-2 bg-[#1A1A1D] px-3 py-2 rounded-xl border border-white/10 text-xs">
            <Building2 className="w-4 h-4 text-[#C3073F]" />
            <select
              value={selectedBrandId}
              onChange={(e) => handleBrandChange(e.target.value)}
              className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
            >
              {brands.map(b => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          {/* Process Selector */}
          <div className="flex items-center gap-2 bg-[#1A1A1D] px-3 py-2 rounded-xl border border-white/10 text-xs">
            <Layers className="w-4 h-4 text-[#C3073F]" />
            <select
              value={selectedProcessId}
              onChange={(e) => setSelectedProcessId(e.target.value)}
              disabled={brandProcesses.length === 0}
              className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
            >
              {brandProcesses.length === 0 ? (
                <option value="">No configured processes</option>
              ) : (
                brandProcesses.map(p => (
                  <option key={p.brand_process_id || p.id} value={p.brand_process_id || p.id}>
                    {p.process_name} ({p.process_code})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* SLA & Status Pill */}
          {bp && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-[#9CA3AF]">
              <span>Coverage:</span>
              <span className={`font-bold ${bp.continuous_coverage ? 'text-[#FF85A1]' : 'text-emerald-400'}`}>
                {bp.continuous_coverage ? '24x7 Mandatory' : 'Standard Shifts'}
              </span>
              <span>•</span>
              <span>SLA: <strong className="text-white">100% Target</strong></span>
            </div>
          )}
        </div>

        {/* View Switcher Pills */}
        <div className="flex items-center gap-1.5 bg-[#1A1A1D] p-1 rounded-xl border border-white/10">
          <button
            onClick={() => setCalendarTab('preview')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              calendarTab === 'preview'
                ? 'bg-[#C3073F] text-white shadow-md shadow-[#C3073F]/20'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Monthly Preview</span>
          </button>

          <button
            onClick={() => setCalendarTab('weekly')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              calendarTab === 'weekly'
                ? 'bg-[#C3073F] text-white shadow-md shadow-[#C3073F]/20'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>7-Day Schedule</span>
          </button>

          <button
            onClick={() => setCalendarTab('holidays')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              calendarTab === 'holidays'
                ? 'bg-[#C3073F] text-white shadow-md shadow-[#C3073F]/20'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" />
            <span>Holidays ({calendarData?.holidays?.length || 0})</span>
          </button>

          <button
            onClick={() => setCalendarTab('overrides')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              calendarTab === 'overrides'
                ? 'bg-[#C3073F] text-white shadow-md shadow-[#C3073F]/20'
                : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Overrides ({calendarData?.overrides?.length || 0})</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-24 text-center rounded-2xl bg-[#222226] border border-white/10">
          <div className="w-8 h-8 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-[#9CA3AF]">Loading operating calendar & precedence rules...</p>
        </div>
      ) : !bp ? (
        <div className="py-24 text-center rounded-2xl bg-[#222226] border border-white/10">
          <Layers className="w-10 h-10 text-[#9CA3AF] mx-auto mb-3 opacity-40" />
          <h3 className="text-base font-bold text-white">No Process Selected</h3>
          <p className="text-xs text-[#9CA3AF] mt-1">Please select an active brand and process track above.</p>
        </div>
      ) : (
        <>
          {/* TAB 1: VISUAL MONTHLY CALENDAR PREVIEW */}
          {calendarTab === 'preview' && (
            <div className="space-y-4">
              {/* Month Navigation & Summary Header */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#222226] border border-white/10">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleMonthChange('prev')}
                    className="p-1.5 rounded-lg border border-white/10 text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="font-mono text-sm font-bold text-white px-3 py-1 rounded-lg bg-white/5 border border-white/10">
                    {previewMonth}
                  </div>
                  <button
                    onClick={() => handleMonthChange('next')}
                    className="p-1.5 rounded-lg border border-white/10 text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Precedence Legend */}
                <div className="flex flex-wrap items-center gap-2 text-[10px]">
                  <span className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#222226] border border-white/10 text-white">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span>Normal Operating</span>
                  </span>
                  <span className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#101012] border border-white/5 text-[#9CA3AF]">
                    <span className="w-2 h-2 rounded-full bg-zinc-500" />
                    <span>Weekly Off</span>
                  </span>
                  <span className="flex items-center gap-1.5 px-2 py-1 rounded bg-rose-950/40 border border-rose-500/40 text-rose-300">
                    <span className="w-2 h-2 rounded-full bg-rose-400" />
                    <span>Public Holiday</span>
                  </span>
                  <span className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#950740]/40 border border-[#C3073F]/40 text-[#FF85A1]">
                    <span className="w-2 h-2 rounded-full bg-[#C3073F]" />
                    <span>Special Override (Highest Priority)</span>
                  </span>
                </div>
              </div>

              {/* Monthly Metrics Summary Strip */}
              {previewData?.summary && (
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                  <div className="p-3 rounded-xl bg-[#222226] border border-white/10">
                    <div className="text-[10px] text-[#9CA3AF] uppercase font-bold">Total Days</div>
                    <div className="text-xl font-extrabold text-white mt-1">{previewData.summary.total_days}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#222226] border border-white/10">
                    <div className="text-[10px] text-emerald-400 uppercase font-bold">Operating Days</div>
                    <div className="text-xl font-extrabold text-emerald-300 mt-1">{previewData.summary.operating_days}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#222226] border border-white/10">
                    <div className="text-[10px] text-[#9CA3AF] uppercase font-bold">Weekly Offs</div>
                    <div className="text-xl font-extrabold text-white mt-1">{previewData.summary.weekly_offs}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#222226] border border-white/10">
                    <div className="text-[10px] text-rose-400 uppercase font-bold">Holidays</div>
                    <div className="text-xl font-extrabold text-rose-300 mt-1">{previewData.summary.holidays_count}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#222226] border border-white/10">
                    <div className="text-[10px] text-[#FF85A1] uppercase font-bold">Overrides</div>
                    <div className="text-xl font-extrabold text-[#FF85A1] mt-1">{previewData.summary.special_overrides_count}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#222226] border border-white/10">
                    <div className="text-[10px] text-amber-400 uppercase font-bold">Demand Slots</div>
                    <div className="text-xl font-extrabold text-amber-300 mt-1">{previewData.summary.total_required_staffing_slots}</div>
                  </div>
                </div>
              )}

              {/* 7-Column Calendar Grid */}
              <div className="rounded-2xl bg-[#222226] border border-white/10 overflow-hidden p-4">
                {/* Day Header Row */}
                <div className="grid grid-cols-7 gap-2 mb-2 text-center text-[11px] font-bold uppercase text-[#9CA3AF] pb-2 border-b border-white/10">
                  <span>Sun</span>
                  <span>Mon</span>
                  <span>Tue</span>
                  <span>Wed</span>
                  <span>Thu</span>
                  <span>Fri</span>
                  <span>Sat</span>
                </div>

                {/* Day Grid Cells */}
                {previewLoading ? (
                  <div className="py-24 text-center">
                    <div className="w-8 h-8 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <span className="text-xs text-[#9CA3AF]">Evaluating calendar precedence rules...</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-7 gap-2">
                    {/* Padding cells for start of month */}
                    {Array.from({ length: previewData?.days?.[0]?.day_of_week || 0 }).map((_, i) => (
                      <div key={`empty-${i}`} className="min-h-[100px] rounded-xl bg-[#1A1A1D]/30 border border-white/[0.02]" />
                    ))}

                    {/* Resolved Days */}
                    {previewData?.days?.map(d => {
                      let cellStyle = 'bg-[#1A1A1D] border-white/10 text-white';
                      let badgeStyle = 'bg-white/10 text-white/80';

                      if (d.status === 'SPECIAL_OVERRIDE') {
                        cellStyle = 'bg-[#950740]/20 border-[#C3073F] ring-1 ring-[#C3073F]/40';
                        badgeStyle = 'bg-[#C3073F] text-white font-extrabold';
                      } else if (d.status === 'HOLIDAY_CLOSED') {
                        cellStyle = 'bg-rose-950/30 border-rose-500/40';
                        badgeStyle = 'bg-rose-600/30 text-rose-300 border border-rose-500/40';
                      } else if (d.status === 'HOLIDAY_OPEN') {
                        cellStyle = 'bg-amber-950/30 border-amber-500/40';
                        badgeStyle = 'bg-amber-600/30 text-amber-300 border border-amber-500/40';
                      } else if (d.status === 'WEEKLY_OFF') {
                        cellStyle = 'bg-[#141416] border-white/5 opacity-50';
                        badgeStyle = 'bg-white/5 text-[#9CA3AF]';
                      }

                      return (
                        <div
                          key={d.date}
                          className={`min-h-[100px] p-2.5 rounded-xl border flex flex-col justify-between transition-all hover:scale-[1.01] ${cellStyle}`}
                        >
                          {/* Day Number & Status Badge */}
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-white">
                              {d.day_number}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider ${badgeStyle}`}>
                              {d.status === 'SPECIAL_OVERRIDE' ? 'Override' : 
                               d.status.startsWith('HOLIDAY') ? 'Holiday' : 
                               d.status === 'WEEKLY_OFF' ? 'Off' : 'Open'}
                            </span>
                          </div>

                          {/* Middle: Details */}
                          <div className="my-1 text-[10px] leading-tight">
                            {d.is_open ? (
                              <>
                                <div className="font-semibold text-white/90 truncate">{d.open_time} - {d.close_time}</div>
                                <div className="text-emerald-400 font-bold mt-0.5">Req: {d.required_staffing} staff</div>
                              </>
                            ) : (
                              <div className="text-[#9CA3AF] italic text-[10px]">Closed</div>
                            )}
                            {d.reason && (
                              <div className="text-[#FF85A1] text-[9px] truncate mt-0.5" title={d.reason}>
                                {d.reason}
                              </div>
                            )}
                          </div>

                          {/* Bottom Indicator */}
                          <div className="text-[9px] text-[#9CA3AF] truncate">
                            {d.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: 7-DAY WEEKLY SCHEDULE & STAFFING RULES */}
          {calendarTab === 'weekly' && (
            <div className="space-y-6">
              {/* Staffing Parameters Card */}
              <div className="p-5 rounded-2xl bg-[#222226] border border-white/10 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C3073F]" />
                    <h4 className="text-sm font-bold text-white uppercase tracking-wider">
                      Staffing Parameters for {bp.brand_code} - {bp.process_code}
                    </h4>
                  </div>
                  <span className="text-xs text-[#9CA3AF]">Validation Rule: Min ≤ Target ≤ Max</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                      Minimum Staffing <span className="text-[#C3073F]">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={staffing.min_staffing}
                      onChange={(e) => setStaffing(prev => ({ ...prev, min_staffing: e.target.value }))}
                      disabled={!isAdmin}
                      className="w-full px-3 py-2 rounded-xl bg-[#1A1A1D] border border-white/10 text-white font-mono text-sm focus:outline-none focus:border-[#C3073F]"
                    />
                    <span className="text-[10px] text-[#9CA3AF] mt-1 block">Base headcount for shift</span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                      Target Staffing <span className="text-[#C3073F]">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={staffing.target_staffing}
                      onChange={(e) => setStaffing(prev => ({ ...prev, target_staffing: e.target.value }))}
                      disabled={!isAdmin}
                      className="w-full px-3 py-2 rounded-xl bg-[#1A1A1D] border border-white/10 text-white font-mono text-sm focus:outline-none focus:border-[#C3073F]"
                    />
                    <span className="text-[10px] text-[#9CA3AF] mt-1 block">Optimized capacity for SLA</span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                      Max Staffing Cap
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={staffing.max_staffing}
                      onChange={(e) => setStaffing(prev => ({ ...prev, max_staffing: e.target.value }))}
                      disabled={!isAdmin}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-xl bg-[#1A1A1D] border border-white/10 text-white font-mono text-sm focus:outline-none focus:border-[#C3073F]"
                    />
                    <span className="text-[10px] text-[#9CA3AF] mt-1 block">Maximum allowed roster</span>
                  </div>

                  <div className="flex flex-col justify-center">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-white">
                      <input
                        type="checkbox"
                        checked={staffing.continuous_coverage}
                        onChange={(e) => setStaffing(prev => ({ ...prev, continuous_coverage: e.target.checked }))}
                        disabled={!isAdmin}
                        className="w-4 h-4 accent-[#C3073F] rounded cursor-pointer"
                      />
                      <span>24x7 Continuous Coverage</span>
                    </label>
                    <span className="text-[10px] text-[#9CA3AF] mt-1">Requires 3 shifts every calendar day</span>
                  </div>
                </div>
              </div>

              {/* 7-Day Weekly Grid Cards */}
              <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                {DAY_LABELS.map(dayInfo => {
                  const daySchedule = weeklySchedule.find(s => s.day_of_week === dayInfo.index) || {
                    day_of_week: dayInfo.index,
                    is_open: dayInfo.index !== 0,
                    open_time: '09:00',
                    close_time: '18:00',
                    required_staffing: staffing.min_staffing
                  };

                  return (
                    <div
                      key={dayInfo.index}
                      className={`p-4 rounded-2xl border transition-all ${
                        daySchedule.is_open
                          ? 'bg-[#222226] border-white/10'
                          : 'bg-[#1A1A1D]/50 border-white/5 opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-white/10">
                        <span className="font-bold text-white text-xs">{dayInfo.label}</span>
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => handleWeeklyDayChange(dayInfo.index, 'is_open', !daySchedule.is_open)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                              daySchedule.is_open
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-zinc-500/20 text-zinc-400 border border-zinc-500/30'
                            }`}
                          >
                            {daySchedule.is_open ? 'OPEN' : 'CLOSED'}
                          </button>
                        ) : (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            daySchedule.is_open ? 'text-emerald-400' : 'text-zinc-400'
                          }`}>
                            {daySchedule.is_open ? 'OPEN' : 'CLOSED'}
                          </span>
                        )}
                      </div>

                      {daySchedule.is_open ? (
                        <div className="mt-3 space-y-2.5 text-xs">
                          <div>
                            <label className="block text-[10px] text-[#9CA3AF] mb-0.5">Open Time</label>
                            <input
                              type="time"
                              value={daySchedule.open_time || '09:00'}
                              onChange={(e) => handleWeeklyDayChange(dayInfo.index, 'open_time', e.target.value)}
                              disabled={!isAdmin}
                              className="w-full px-2 py-1 rounded-lg bg-[#1A1A1D] border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-[#C3073F]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] text-[#9CA3AF] mb-0.5">Close Time</label>
                            <input
                              type="time"
                              value={daySchedule.close_time || '18:00'}
                              onChange={(e) => handleWeeklyDayChange(dayInfo.index, 'close_time', e.target.value)}
                              disabled={!isAdmin}
                              className="w-full px-2 py-1 rounded-lg bg-[#1A1A1D] border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-[#C3073F]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] text-[#9CA3AF] mb-0.5">Staff Required</label>
                            <input
                              type="number"
                              min="0"
                              value={daySchedule.required_staffing || 1}
                              onChange={(e) => handleWeeklyDayChange(dayInfo.index, 'required_staffing', parseInt(e.target.value, 10) || 0)}
                              disabled={!isAdmin}
                              className="w-full px-2 py-1 rounded-lg bg-[#1A1A1D] border border-white/10 text-white font-mono text-xs focus:outline-none focus:border-[#C3073F]"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="py-8 text-center text-[#9CA3AF] text-xs italic">
                          Closed / Off
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Save Bar */}
              {isAdmin && (
                <div className="flex items-center justify-end gap-3 p-4 rounded-2xl bg-[#222226] border border-white/10">
                  <span className="text-xs text-[#9CA3AF]">
                    Changes will update the recurring weekly baseline for {bp.brand_code} - {bp.process_code}
                  </span>
                  <button
                    onClick={handleSaveWeeklySchedule}
                    disabled={savingSchedule}
                    className="px-6 py-2.5 rounded-xl bg-[#C3073F] hover:bg-[#950740] text-white text-xs font-bold transition-all shadow-lg shadow-[#C3073F]/20 flex items-center gap-2"
                  >
                    {savingSchedule ? (
                      <span>Saving...</span>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Save Weekly Schedule</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PUBLIC HOLIDAYS */}
          {calendarTab === 'holidays' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-[#222226] border border-white/10">
                <div>
                  <h4 className="text-sm font-bold text-white">Public Holidays Directory</h4>
                  <p className="text-xs text-[#9CA3AF]">Holidays apply operational closure or special schedules</p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => setIsHolidayModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-[#C3073F] hover:bg-[#950740] text-white text-xs font-bold transition-all flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Public Holiday</span>
                  </button>
                )}
              </div>

              <div className="rounded-2xl bg-[#222226] border border-white/10 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#1A1A1D] text-[#9CA3AF] uppercase text-[10px] tracking-wider border-b border-white/10">
                    <tr>
                      <th className="px-4 py-3">Holiday Date</th>
                      <th className="px-3 py-3">Holiday Name</th>
                      <th className="px-3 py-3">Operational Status</th>
                      <th className="px-3 py-3">Special Hours</th>
                      <th className="px-3 py-3">Staffing</th>
                      <th className="px-3 py-3">Description</th>
                      {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {calendarData?.holidays?.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-[#9CA3AF]">
                          No public holidays configured for this calendar track.
                        </td>
                      </tr>
                    ) : (
                      calendarData?.holidays?.map(h => (
                        <tr key={h.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-mono font-bold text-white whitespace-nowrap">
                            {h.holiday_date}
                          </td>
                          <td className="px-3 py-3 font-bold text-white">{h.name}</td>
                          <td className="px-3 py-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              h.is_closed
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            }`}>
                              {h.is_closed ? 'CLOSED' : 'SPECIAL OPERATING'}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-mono text-[#9CA3AF]">
                            {h.is_closed ? 'Closed all day' : `${h.open_time} - ${h.close_time}`}
                          </td>
                          <td className="px-3 py-3 text-white font-semibold">
                            {h.is_closed ? '0' : `${h.required_staffing} staff`}
                          </td>
                          <td className="px-3 py-3 text-[#9CA3AF] max-w-xs truncate">
                            {h.description || 'Public Holiday'}
                          </td>
                          {isAdmin && (
                            <td className="px-4 py-3 text-right">
                              <button
                                onClick={() => handleDeleteHoliday(h.id)}
                                className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors"
                                title="Remove Holiday"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: DATE OVERRIDES */}
          {calendarTab === 'overrides' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-[#222226] border border-white/10">
                <div>
                  <h4 className="text-sm font-bold text-white">Special Date Overrides</h4>
                  <p className="text-xs text-[#9CA3AF]">
                    Overrides take <strong className="text-[#FF85A1]">highest precedence</strong> over standard weekly operating days & Sunday closures
                  </p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => setIsOverrideModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-[#C3073F] hover:bg-[#950740] text-white text-xs font-bold transition-all flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Date Override</span>
                  </button>
                )}
              </div>

              <div className="rounded-2xl bg-[#222226] border border-white/10 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#1A1A1D] text-[#9CA3AF] uppercase text-[10px] tracking-wider border-b border-white/10">
                    <tr>
                      <th className="px-4 py-3">Override Date</th>
                      <th className="px-3 py-3">Override Type</th>
                      <th className="px-3 py-3">Operation</th>
                      <th className="px-3 py-3">Hours</th>
                      <th className="px-3 py-3">Required Staffing</th>
                      <th className="px-3 py-3">Operational Reason</th>
                      {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {calendarData?.overrides?.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-[#9CA3AF]">
                          No special date overrides active for this process.
                        </td>
                      </tr>
                    ) : (
                      calendarData?.overrides?.map(o => (
                        <tr key={o.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-mono font-bold text-white whitespace-nowrap">
                            {o.override_date}
                          </td>
                          <td className="px-3 py-3 font-bold text-[#FF85A1]">
                            {o.override_type.replace(/_/g, ' ')}
                          </td>
                          <td className="px-3 py-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              o.is_open
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            }`}>
                              {o.is_open ? 'OPEN' : 'CLOSED'}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-mono text-[#9CA3AF]">
                            {o.is_open ? `${o.open_time} - ${o.close_time}` : 'Closed'}
                          </td>
                          <td className="px-3 py-3 font-bold text-white">
                            {o.is_open ? `${o.required_staffing} staff` : '0'}
                          </td>
                          <td className="px-3 py-3 text-[#9CA3AF] max-w-xs truncate">
                            {o.reason || 'Operational Exception'}
                          </td>
                          {isAdmin && (
                            <td className="px-4 py-3 text-right">
                              <button
                                onClick={() => handleDeleteOverride(o.id)}
                                className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors"
                                title="Remove Override"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL: ADD HOLIDAY */}
      {isHolidayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-bold text-white">Add Public Holiday</h3>
              <button onClick={() => setIsHolidayModalOpen(false)} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddHoliday} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                  Holiday Name <span className="text-[#C3073F]">*</span>
                </label>
                <input
                  type="text"
                  value={holidayForm.name}
                  onChange={(e) => setHolidayForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Diwali Festival Day"
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                  Date <span className="text-[#C3073F]">*</span>
                </label>
                <input
                  type="date"
                  value={holidayForm.holiday_date}
                  onChange={(e) => setHolidayForm(prev => ({ ...prev, holiday_date: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                  required
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9CA3AF]">Completely Closed on Holiday</span>
                <input
                  type="checkbox"
                  checked={holidayForm.is_closed}
                  onChange={(e) => setHolidayForm(prev => ({ ...prev, is_closed: e.target.checked }))}
                  className="w-4 h-4 accent-[#C3073F] rounded cursor-pointer"
                />
              </div>

              {!holidayForm.is_closed && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#9CA3AF]">Open Time</label>
                    <input
                      type="time"
                      value={holidayForm.open_time}
                      onChange={(e) => setHolidayForm(prev => ({ ...prev, open_time: e.target.value }))}
                      className="w-full px-2 py-1 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#9CA3AF]">Close Time</label>
                    <input
                      type="time"
                      value={holidayForm.close_time}
                      onChange={(e) => setHolidayForm(prev => ({ ...prev, close_time: e.target.value }))}
                      className="w-full px-2 py-1 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#9CA3AF]">Staff Req.</label>
                    <input
                      type="number"
                      min="1"
                      value={holidayForm.required_staffing}
                      onChange={(e) => setHolidayForm(prev => ({ ...prev, required_staffing: e.target.value }))}
                      className="w-full px-2 py-1 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Description</label>
                <input
                  type="text"
                  value={holidayForm.description}
                  onChange={(e) => setHolidayForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Government gazetted festival"
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsHolidayModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/10 text-xs text-[#9CA3AF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#C3073F] text-white text-xs font-bold"
                >
                  Add Holiday
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD DATE OVERRIDE */}
      {isOverrideModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-bold text-white">Add Date Override</h3>
              <button onClick={() => setIsOverrideModalOpen(false)} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddOverride} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                  Override Date <span className="text-[#C3073F]">*</span>
                </label>
                <input
                  type="date"
                  value={overrideForm.override_date}
                  onChange={(e) => setOverrideForm(prev => ({ ...prev, override_date: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Override Type</label>
                <select
                  value={overrideForm.override_type}
                  onChange={(e) => setOverrideForm(prev => ({ ...prev, override_type: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                >
                  <option value="WORKING_SUNDAY">Special Working Sunday</option>
                  <option value="TEMPORARY_CLOSURE">Temporary Closure</option>
                  <option value="EXTENDED_HOURS">Extended Operating Hours</option>
                  <option value="REDUCED_STAFFING">Reduced Staffing Day</option>
                  <option value="SPECIAL_EVENT">Flash Sale / Surge Event</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9CA3AF]">Is Open for Shifts</span>
                <input
                  type="checkbox"
                  checked={overrideForm.is_open}
                  onChange={(e) => setOverrideForm(prev => ({ ...prev, is_open: e.target.checked }))}
                  className="w-4 h-4 accent-[#C3073F] rounded cursor-pointer"
                />
              </div>

              {overrideForm.is_open && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#9CA3AF]">Open Time</label>
                    <input
                      type="time"
                      value={overrideForm.open_time}
                      onChange={(e) => setOverrideForm(prev => ({ ...prev, open_time: e.target.value }))}
                      className="w-full px-2 py-1 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#9CA3AF]">Close Time</label>
                    <input
                      type="time"
                      value={overrideForm.close_time}
                      onChange={(e) => setOverrideForm(prev => ({ ...prev, close_time: e.target.value }))}
                      className="w-full px-2 py-1 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#9CA3AF]">Staff Req.</label>
                    <input
                      type="number"
                      min="1"
                      value={overrideForm.required_staffing}
                      onChange={(e) => setOverrideForm(prev => ({ ...prev, required_staffing: e.target.value }))}
                      className="w-full px-2 py-1 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Reason / Notes</label>
                <input
                  type="text"
                  value={overrideForm.reason}
                  onChange={(e) => setOverrideForm(prev => ({ ...prev, reason: e.target.value }))}
                  placeholder="e.g. VIP Flash Sale surge coverage"
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsOverrideModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/10 text-xs text-[#9CA3AF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#C3073F] text-white text-xs font-bold"
                >
                  Save Override
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


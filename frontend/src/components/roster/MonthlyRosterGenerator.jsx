import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Play, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Clock, 
  Users, 
  Calendar, 
  Layers, 
  Building2, 
  ShieldCheck, 
  RefreshCw,
  Sliders,
  ChevronRight,
  Info
} from 'lucide-react';
import { rosterApi, brandApi, podApi, employeeApi } from '../../services/api';
import GlowButton from '../common/GlowButton';
import { getCurrentMonthStr } from '../../lib/utils';

export default function MonthlyRosterGenerator({ onRosterGenerated, onSelectRoster }) {
  const [month, setMonth] = useState(getCurrentMonthStr());
  const [scope, setScope] = useState('ORGANIZATION');
  const [scopeId, setScopeId] = useState('');
  const [changeNotes, setChangeNotes] = useState('Intelligent constraint-aware monthly draft');

  // Option lists
  const [pods, setPods] = useState([]);
  const [brands, setBrands] = useState([]);

  // Pre-validation state
  const [preValidation, setPreValidation] = useState(null);
  const [checking, setChecking] = useState(false);

  // Generation state
  const [generating, setGenerating] = useState(false);
  const [generationResult, setGenerationResult] = useState(null);
  const [error, setError] = useState(null);

  // Load selection targets
  useEffect(() => {
    const loadTargets = async () => {
      try {
        const [podsRes, brandsRes] = await Promise.all([
          podApi.getPods(),
          brandApi.getBrands({ limit: 100 })
        ]);
        if (podsRes.data.success) setPods(podsRes.data.pods || []);
        if (brandsRes.data.success) setBrands(brandsRes.data.brands || []);
      } catch (err) {
        console.error('Failed to load generator target options:', err);
      }
    };
    loadTargets();
  }, []);

  // Run Pre-Validation Check
  const handlePreValidate = async () => {
    setChecking(true);
    setError(null);
    setPreValidation(null);
    try {
      const res = await rosterApi.preValidate({
        month,
        scope,
        scopeId: scope === 'ORGANIZATION' ? null : parseInt(scopeId, 10) || null
      });
      if (res.data.success) {
        setPreValidation(res.data);
      } else {
        setError(res.data.message || 'Pre-validation failed');
      }
    } catch (err) {
      console.error('Pre-validation error:', err);
      setError(err.response?.data?.message || 'Failed to perform pre-validation health check');
    } finally {
      setChecking(false);
    }
  };

  // Run Generation
  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    setGenerationResult(null);
    try {
      const [yearStr, monthNumStr] = month.split('-');
      const res = await rosterApi.generate({
        month,
        year: parseInt(yearStr, 10),
        scope,
        scopeId: scope === 'ORGANIZATION' ? null : parseInt(scopeId, 10) || null,
        changeNotes
      });

      if (res.data.success) {
        setGenerationResult(res.data);
        if (onRosterGenerated) {
          onRosterGenerated(res.data);
        }
      } else {
        setError(res.data.message || 'Failed to generate monthly roster');
      }
    } catch (err) {
      console.error('Generation error:', err);
      setError(err.response?.data?.message || 'Monthly roster generation failed due to hard constraint or configuration error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#202024] via-[#26262B] to-[#1A1A1D] border border-white/10 p-6 sm:p-8">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#950740]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#950740]/20 border border-[#950740]/30 text-[#FF4D6D] text-xs font-semibold uppercase tracking-wider mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              Intelligent Deterministic Scheduling Engine
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Monthly Roster Generator
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handlePreValidate}
              disabled={checking || generating}
              className="px-4 py-2.5 rounded-xl border border-white/15 hover:border-white/30 bg-[#2C2C30] hover:bg-[#343438] text-white text-xs font-semibold transition flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin text-[#FF4D6D]' : 'text-[#9CA3AF]'}`} />
              {checking ? 'Checking System...' : 'Pre-Generation Check'}
            </button>
            <GlowButton
              onClick={handleGenerate}
              disabled={generating}
              variant="crimson"
              size="md"
              icon={generating ? RefreshCw : Play}
              className="text-xs uppercase tracking-wider font-semibold shadow-lg shadow-[#950740]/20"
            >
              {generating ? 'Solving Constraints...' : 'Generate Roster Draft'}
            </GlowButton>
          </div>
        </div>
      </div>

      {/* Configuration Controls Bar */}
      <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg">
        <div className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF] mb-4 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#FF4D6D]" />
          Generation Scope & Period Parameters
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Month Selector */}
          <div>
            <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
              Scheduling Period (Month)
            </label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-white"
            />
          </div>

          {/* Scope Selector */}
          <div>
            <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
              Scheduling Scope
            </label>
            <select
              value={scope}
              onChange={(e) => {
                setScope(e.target.value);
                setScopeId('');
              }}
              className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-white"
            >
              <option value="ORGANIZATION">Organization (All Pods & Brands)</option>
              <option value="POD">Specific Operational Pod</option>
              <option value="BRAND">Specific D2C Brand</option>
            </select>
          </div>

          {/* Target Specific Scope (if not ORGANIZATION) */}
          {scope !== 'ORGANIZATION' && (
            <div>
              <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
                Target {scope === 'POD' ? 'Pod' : 'Brand'}
              </label>
              <select
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-white"
              >
                <option value="">Select target...</option>
                {scope === 'POD'
                  ? pods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.member_count || 0} members)
                      </option>
                    ))
                  : brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
              </select>
            </div>
          )}

          {/* Change Notes */}
          <div className={scope === 'ORGANIZATION' ? 'sm:col-span-2' : ''}>
            <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
              Draft Version Notes
            </label>
            <input
              type="text"
              value={changeNotes}
              onChange={(e) => setChangeNotes(e.target.value)}
              placeholder="e.g. November peak coverage baseline"
              className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-white"
            />
          </div>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="bg-[#950740]/20 border border-[#950740] rounded-xl p-4 flex items-start gap-3">
          <XCircle className="w-5 h-5 text-[#FF4D6D] shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-bold text-white uppercase tracking-wider">Generation Blocked</div>
            <p className="text-xs text-[#FFC4D1] mt-0.5 leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      {/* Pre-Validation Results Card */}
      {preValidation && (
        <div className="bg-[#222226] border border-white/10 rounded-2xl p-5 shadow-lg animate-fadeIn">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              <span className="text-xs font-bold uppercase tracking-wider text-white">
                Pre-Generation System Health & Input Audit
              </span>
            </div>
            <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
              preValidation.isValid 
                ? 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30' 
                : 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/30'
            }`}>
              {preValidation.isValid ? 'READINESS VERIFIED' : 'BLOCKERS DETECTED'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[10px] uppercase font-bold text-[#9CA3AF]">Employees</div>
              <div className="text-lg font-extrabold text-white mt-0.5">{preValidation.metrics?.totalEmployees || 0}</div>
              <div className="text-[10px] text-[#10B981] mt-0.5 font-medium">{preValidation.metrics?.activeEmployees || 0} active specialists</div>
            </div>

            <div className="p-3 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[10px] uppercase font-bold text-[#9CA3AF]">Processes</div>
              <div className="text-lg font-extrabold text-white mt-0.5">{preValidation.metrics?.totalBrandProcesses || 0}</div>
              <div className="text-[10px] text-[#9CA3AF] mt-0.5">SLA tracks</div>
            </div>

            <div className="p-3 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[10px] uppercase font-bold text-[#9CA3AF]">Schedules</div>
              <div className="text-lg font-extrabold text-white mt-0.5">{preValidation.metrics?.totalOperatingSchedules || 0}</div>
              <div className="text-[10px] text-[#9CA3AF] mt-0.5">Weekly rules</div>
            </div>

            <div className="p-3 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[10px] uppercase font-bold text-[#9CA3AF]">Weekly Offs</div>
              <div className="text-lg font-extrabold text-white mt-0.5">{preValidation.metrics?.totalWeeklyOffRules || 0}</div>
              <div className="text-[10px] text-[#9CA3AF] mt-0.5">Profiles active</div>
            </div>

            <div className="p-3 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[10px] uppercase font-bold text-[#9CA3AF]">Approved Leaves</div>
              <div className="text-lg font-extrabold text-[#3B82F6] mt-0.5">{preValidation.metrics?.approvedLeaves || 0}</div>
              <div className="text-[10px] text-[#9CA3AF] mt-0.5">Pre-blocked days</div>
            </div>

            <div className="p-3 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[10px] uppercase font-bold text-[#9CA3AF]">Public Holidays</div>
              <div className="text-lg font-extrabold text-[#F59E0B] mt-0.5">{preValidation.metrics?.publicHolidays || 0}</div>
              <div className="text-[10px] text-[#9CA3AF] mt-0.5">{preValidation.metrics?.dateOverrides || 0} overrides</div>
            </div>
          </div>

          {preValidation.warnings && preValidation.warnings.length > 0 && (
            <div className="mt-3.5 p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <div className="text-xs text-[#F59E0B] space-y-0.5">
                {preValidation.warnings.map((w, idx) => (
                  <div key={idx}>• {w}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Generation Complete Result Callout */}
      {generationResult && (
        <div className="bg-[#222226] border border-[#10B981]/30 rounded-2xl p-6 shadow-xl animate-fadeIn">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#10B981]/20 border border-[#10B981]/40 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5 text-[#10B981]" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Roster Draft #{generationResult.rosterId} (Version {generationResult.versionNumber}) Generated!
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  Deterministic algorithm solved constraints in {generationResult.executionTimeMs}ms with zero hard violations.
                </p>
              </div>
            </div>

            <button
              onClick={() => onSelectRoster && onSelectRoster(generationResult.rosterId, generationResult.versionId)}
              className="px-4 py-2 bg-[#950740] hover:bg-[#C3073F] text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shadow-md shadow-[#950740]/30"
            >
              Open Interactive Preview
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5">
            <div className="p-4 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Assigned Shifts</div>
              <div className="text-2xl font-black text-white mt-1">{generationResult.totalAssignments}</div>
              <div className="text-[11px] text-[#10B981] mt-0.5">0 double-bookings</div>
            </div>

            <div className="p-4 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Coverage Rate</div>
              <div className="text-2xl font-black text-white mt-1">
                {generationResult.coverageReport?.summary?.overallCoveragePercent || 0}%
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                {generationResult.coverageReport?.summary?.fullyCoveredCombinations || 0} shifts fully covered
              </div>
            </div>

            <div className="p-4 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Coverage Gaps</div>
              <div className="text-2xl font-black text-[#F59E0B] mt-1">
                {generationResult.coverageReport?.summary?.understaffedCombinations || 0}
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-0.5">Recorded in gap ledger</div>
            </div>

            <div className="p-4 bg-[#1A1A1D] rounded-xl border border-white/5">
              <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Audit Conflicts</div>
              <div className="text-2xl font-black text-white mt-1">
                {generationResult.conflictsSummary?.hardViolations || 0}
              </div>
              <div className="text-[11px] text-[#10B981] mt-0.5">
                {generationResult.conflictsSummary?.warnings || 0} soft warnings
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


import React, { useState, useEffect } from 'react';
import { 
  X, 
  History, 
  GitBranch, 
  GitCommit, 
  ArrowRight, 
  CheckCircle2, 
  Clock, 
  Sparkles,
  Layers,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { rosterApi } from '../../services/api';
import GlowButton from '../common/GlowButton';

export default function RosterVersionHistoryModal({
  isOpen,
  onClose,
  rosterId,
  currentVersionId,
  onSelectVersion
}) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [compareV1, setCompareV1] = useState('');
  const [compareV2, setCompareV2] = useState('');
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);

  useEffect(() => {
    if (isOpen && rosterId) {
      loadVersions();
    }
  }, [isOpen, rosterId]);

  const loadVersions = async () => {
    setLoading(true);
    try {
      const res = await rosterApi.getVersions(rosterId);
      if (res.data.success) {
        const vList = res.data.versions || [];
        setVersions(vList);
        if (vList.length >= 2) {
          setCompareV1(vList[1].id.toString());
          setCompareV2(vList[0].id.toString());
        }
      }
    } catch (err) {
      console.error('Failed to load version history:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCompare = async () => {
    if (!compareV1 || !compareV2 || compareV1 === compareV2) return;
    setComparing(true);
    setComparison(null);
    try {
      const res = await rosterApi.compareVersions(rosterId, compareV1, compareV2);
      if (res.data.success) {
        setComparison(res.data.diff);
      }
    } catch (err) {
      console.error('Failed to compare versions:', err);
    } finally {
      setComparing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-[#202024] border border-white/15 rounded-2xl max-w-3xl w-full p-6 shadow-2xl relative max-h-[90vh] flex flex-col">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-[#9CA3AF] hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-2.5 pb-4 border-b border-white/10 shrink-0">
          <div className="p-2.5 rounded-xl bg-[#950740]/20 border border-[#950740]/30 text-[#FF4D6D]">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">
              Roster Version History & Audit Trace
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Immutable record of draft iterations, automated regenerations, and manual supervisor adjustments.
            </p>
          </div>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto py-4 space-y-6 flex-1 pr-1">
          {/* Comparison Bar */}
          {versions.length >= 2 && (
            <div className="p-4 bg-[#1A1A1D] border border-white/10 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                  <GitBranch className="w-4 h-4 text-[#FF4D6D]" />
                  Side-by-Side Version Diff Analyzer
                </span>
                <button
                  onClick={handleCompare}
                  disabled={comparing || !compareV1 || !compareV2 || compareV1 === compareV2}
                  className="px-3 py-1 bg-[#2C2C30] hover:bg-[#950740] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition"
                >
                  {comparing ? 'Comparing...' : 'Run Diff'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#9CA3AF] mb-1">Base Version</label>
                  <select
                    value={compareV1}
                    onChange={(e) => setCompareV1(e.target.value)}
                    className="w-full bg-[#202024] border border-white/15 rounded-lg px-2.5 py-1.5 text-white text-xs"
                  >
                    {versions.map(v => (
                      <option key={v.id} value={v.id}>Version {v.version_number} ({v.status})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase font-bold text-[#9CA3AF] mb-1">Target Version</label>
                  <select
                    value={compareV2}
                    onChange={(e) => setCompareV2(e.target.value)}
                    className="w-full bg-[#202024] border border-white/15 rounded-lg px-2.5 py-1.5 text-white text-xs"
                  >
                    {versions.map(v => (
                      <option key={v.id} value={v.id}>Version {v.version_number} ({v.status})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Diff Result Summary */}
              {comparison && (
                <div className="mt-3 p-3 bg-[#242428] rounded-lg border border-white/5 grid grid-cols-3 gap-2 text-center text-xs">
                  <div>
                    <div className="text-[10px] uppercase text-[#9CA3AF]">Added / Replaced</div>
                    <div className="text-base font-extrabold text-[#10B981]">{comparison.added || 0}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#9CA3AF]">Removed / Changed</div>
                    <div className="text-base font-extrabold text-[#FF4D6D]">{comparison.removed || 0}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#9CA3AF]">Coverage Delta</div>
                    <div className="text-base font-extrabold text-white">
                      {comparison.coverageDelta >= 0 ? `+${comparison.coverageDelta}%` : `${comparison.coverageDelta}%`}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Versions Timeline List */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
              All Captured Versions ({versions.length})
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-[#9CA3AF] flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#FF4D6D]" />
                Loading version audit trail...
              </div>
            ) : (
              versions.map((ver) => {
                const isSelected = ver.id === currentVersionId;
                const summary = typeof ver.summary_json === 'string' 
                  ? JSON.parse(ver.summary_json || '{}') 
                  : (ver.summary_json || {});
                return (
                  <div
                    key={ver.id}
                    className={`p-4 rounded-xl border transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                      isSelected
                        ? 'bg-[#950740]/15 border-[#950740]'
                        : 'bg-[#1A1A1D] border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-white">
                          Version {ver.version_number}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          ver.status === 'PUBLISHED'
                            ? 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30'
                            : ver.status === 'VALIDATED'
                              ? 'bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/30'
                              : ver.status === 'SUPERSEDED'
                                ? 'bg-[#6B7280]/20 text-[#9CA3AF] border border-[#6B7280]/30'
                                : 'bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30'
                        }`}>
                          {ver.status}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] text-[#FF4D6D] font-bold uppercase">
                            (Currently Active)
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#C5C5C8]">
                        {ver.change_summary || 'Generated draft version'}
                      </p>

                      <div className="flex items-center gap-3 text-[10px] text-[#9CA3AF] pt-1">
                        <span>Created {new Date(ver.created_at).toLocaleString()}</span>
                        <span>•</span>
                        <span>{summary.totalAssignments || 0} shifts assigned</span>
                        <span>•</span>
                        <span>{summary.coveragePercentage || summary.overallCoveragePercent || 0}% coverage</span>
                      </div>
                    </div>

                    {!isSelected && (
                      <button
                        onClick={() => {
                          onSelectVersion && onSelectVersion(ver.id, ver.version_number);
                          onClose();
                        }}
                        className="px-3 py-1.5 bg-[#2C2C30] hover:bg-[#950740] text-white rounded-lg text-xs font-semibold transition shrink-0 flex items-center gap-1"
                      >
                        Switch to V{ver.version_number}
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


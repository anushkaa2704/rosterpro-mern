import React, { useState, useEffect } from 'react';
import { 
  X, 
  Send, 
  ShieldCheck, 
  AlertCircle, 
  CheckCircle2, 
  Lock, 
  RefreshCw, 
  Info,
  Calendar,
  Layers
} from 'lucide-react';
import { rosterApi } from '../../services/api';
import GlowButton from '../common/GlowButton';

export default function PublishRosterModal({
  isOpen,
  onClose,
  roster,
  versionId,
  conflicts = [],
  onRosterPublished
}) {
  const [notes, setNotes] = useState('Official executive monthly publication');
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState(null);

  const criticalConflicts = conflicts.filter(c => c.severity === 'CRITICAL');
  const hasCriticalViolations = criticalConflicts.length > 0;

  if (!isOpen) return null;

  const handlePublish = async (e) => {
    e.preventDefault();
    if (hasCriticalViolations) {
      setError('Cannot publish roster: Unresolved critical constraint violations exist.');
      return;
    }

    setPublishing(true);
    setError(null);
    try {
      const res = await rosterApi.publish(roster.id, {
        versionId,
        notes
      });

      if (res.data.success) {
        if (onRosterPublished) {
          onRosterPublished(res.data);
        }
        onClose();
      } else {
        setError(res.data.message || 'Publication failed');
      }
    } catch (err) {
      console.error('Publication error:', err);
      setError(err.response?.data?.message || 'Failed to publish roster version.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-[#202024] border border-white/15 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-[#9CA3AF] hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-2.5 mb-4">
          <div className="p-2.5 rounded-xl bg-[#10B981]/20 border border-[#10B981]/30 text-[#10B981]">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">
              Publish Official Monthly Roster
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Formal authorization and deployment to frontline workforce calendars.
            </p>
          </div>
        </div>

        {/* Roster Target Card */}
        <div className="bg-[#1A1A1D] border border-white/10 rounded-xl p-4 mb-4 space-y-2 text-xs">
          <div className="flex justify-between items-center text-[#C5C5C8]">
            <span className="font-medium">Roster Identifier:</span>
            <span className="font-bold text-white">{roster?.code || `#${roster?.id}`}</span>
          </div>
          <div className="flex justify-between items-center text-[#C5C5C8]">
            <span className="font-medium">Scheduling Month:</span>
            <span className="font-bold text-white">{roster?.month}</span>
          </div>
          <div className="flex justify-between items-center text-[#C5C5C8]">
            <span className="font-medium">Target Version:</span>
            <span className="font-bold text-[#FF4D6D]">Version {roster?.current_version || 1}</span>
          </div>
        </div>

        {/* Constraint Audit Status */}
        {hasCriticalViolations ? (
          <div className="p-4 bg-[#EF4444]/15 border border-[#EF4444]/40 rounded-xl mb-4 space-y-1 text-xs">
            <div className="flex items-center gap-2 font-bold text-[#EF4444]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Publication Blocked: {criticalConflicts.length} Critical Violation(s)</span>
            </div>
            <p className="text-[#FFC4D1] text-[11px] leading-relaxed">
              Hard constraint violations (such as specialists scheduled on approved leaves or double-booked) strictly prevent publication. You must resolve these conflicts in the preview before publishing.
            </p>
          </div>
        ) : (
          <div className="p-3 bg-[#10B981]/15 border border-[#10B981]/30 rounded-xl mb-4 flex items-center gap-2.5 text-xs text-[#10B981]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-medium">
              Integrity Verified: All hard constraints satisfied. Ready for formal deployment.
            </span>
          </div>
        )}

        {/* Error notification */}
        {error && (
          <div className="p-3 bg-[#EF4444]/15 border border-[#EF4444]/40 rounded-xl mb-4 text-xs text-[#FFC4D1]">
            {error}
          </div>
        )}

        {/* Publication Form */}
        <form onSubmit={handlePublish} className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
              Publication Authorization Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Approved by Operations Director & Brand Stakeholders"
              className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#10B981] focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-white"
            />
          </div>

          <div className="p-3 bg-white/[0.03] border border-white/10 rounded-xl text-[11px] text-[#9CA3AF] flex items-start gap-2">
            <Info className="w-3.5 h-3.5 shrink-0 text-[#FF4D6D] mt-0.5" />
            <span>
              Once published, this roster becomes the authoritative schedule visible to all assigned frontline specialists and supervisors. Any previous published versions for this period will be marked as SUPERSEDED.
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={publishing}
              className="px-4 py-2 text-xs font-semibold text-[#C5C5C8] hover:text-white transition"
            >
              Cancel
            </button>
            <GlowButton
              type="submit"
              disabled={publishing || hasCriticalViolations}
              variant="crimson"
              size="sm"
              icon={publishing ? RefreshCw : Send}
              className="text-xs uppercase tracking-wider font-semibold disabled:opacity-40"
            >
              {publishing ? 'Publishing Schedule...' : 'Publish Official Roster'}
            </GlowButton>
          </div>
        </form>
      </div>
    </div>
  );
}


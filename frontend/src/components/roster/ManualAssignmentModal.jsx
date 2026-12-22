import React, { useState, useEffect } from 'react';
import {
  X,
  ArrowRightLeft,
  UserPlus,
  UserMinus,
  Check,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Calendar,
  Building2,
  Layers,
  ShieldAlert,
  UserCheck,
  Trash2
} from 'lucide-react';
import { rosterApi, brandApi, processApi, employeeManagementApi } from '../../services/api';
import GlowButton from '../common/GlowButton';
import { getTodayStr } from '../../lib/utils';

export default function ManualAssignmentModal({
  isOpen,
  onClose,
  rosterId,
  versionId,
  mode = 'ADD', // 'ADD' | 'REPLACE' | 'REMOVE'
  assignment = null,
  targetDate = null,
  targetBrand = null,
  targetProcess = null,
  onAssignmentModified
}) {
  const [employees, setEmployees] = useState([]);
  const [brands, setBrands] = useState([]);
  const [processes, setProcesses] = useState([]);

  // Form states
  const [currentMode, setCurrentMode] = useState(mode);
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [selectedProcessId, setSelectedProcessId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setCurrentMode(mode);
  }, [mode, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setReason('');
      setSelectedUserId('');

      const initDate = assignment?.date || targetDate || getTodayStr();
      setSelectedDate(initDate);

      loadCatalogs();
    }
  }, [isOpen, assignment, targetDate, targetBrand, targetProcess]);

  const loadCatalogs = async () => {
    setFetchingData(true);
    try {
      const [eRes, bRes, pRes] = await Promise.all([
        employeeManagementApi.getEmployees({ limit: 100, status: 'ACTIVE' }),
        brandApi.getBrands({ limit: 100 }),
        processApi.getCatalogProcesses()
      ]);

      if (eRes.data?.success) setEmployees(eRes.data.employees || []);
      if (bRes.data?.success) {
        const bList = bRes.data.brands || [];
        setBrands(bList);
        const defaultBId = targetBrand?.id 
          ? String(targetBrand.id) 
          : (assignment?.brand_id ? String(assignment.brand_id) : (bList[0]?.id ? String(bList[0].id) : ''));
        setSelectedBrandId(defaultBId);
      }
      if (pRes.data?.success) {
        const pList = pRes.data.processes || [];
        setProcesses(pList);
        const defaultPId = targetProcess?.id 
          ? String(targetProcess.id) 
          : (assignment?.process_id ? String(assignment.process_id) : (pList[0]?.id ? String(pList[0].id) : ''));
        setSelectedProcessId(defaultPId);
      }
    } catch (err) {
      console.error('Failed to load catalogs for manual assignment:', err);
    } finally {
      setFetchingData(false);
    }
  };

  if (!isOpen) return null;

  const resolvedDate = assignment?.date || selectedDate;
  const currentSpecialistName = assignment?.employee_name || assignment?.user_name || 'Unassigned Slot';
  const isUnassignedSlot = !assignment?.id || !assignment?.user_id || currentSpecialistName === 'Unassigned Slot';
  const isReplace = currentMode === 'REPLACE' && !isUnassignedSlot;
  const isAdd = currentMode === 'ADD' || (currentMode === 'REPLACE' && isUnassignedSlot);
  const isRemove = currentMode === 'REMOVE';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (!selectedUserId && !isRemove) {
        setError('Please select an active specialist.');
        setLoading(false);
        return;
      }

      if (isRemove && assignment?.id) {
        await rosterApi.removeAssignment(rosterId, assignment.id, {
          versionId,
          reason: reason || 'Manual shift removal by administrator'
        });
      } else if (assignment?.id) {
        // Whether replacing an existing employee or filling an unassigned placeholder row
        await rosterApi.replaceAssignment(rosterId, assignment.id, {
          versionId,
          userId: parseInt(selectedUserId, 10),
          replacementUserId: parseInt(selectedUserId, 10),
          reason: reason || (isUnassignedSlot ? 'Manual assignment to open slot' : 'Manual supervisor replacement')
        });
      } else {
        // Pure new assignment addition
        const bId = selectedBrandId 
          ? parseInt(selectedBrandId, 10) 
          : (targetBrand?.id ? parseInt(targetBrand.id, 10) : (assignment?.brand_id ? parseInt(assignment.brand_id, 10) : null));
        const pId = selectedProcessId 
          ? parseInt(selectedProcessId, 10) 
          : (targetProcess?.id ? parseInt(targetProcess.id, 10) : (assignment?.process_id ? parseInt(assignment.process_id, 10) : null));

        if (!bId || !pId) {
          setError('Please select both Brand and Operational Process.');
          setLoading(false);
          return;
        }

        await rosterApi.addAssignment(rosterId, {
          versionId,
          userId: parseInt(selectedUserId, 10),
          date: resolvedDate,
          brandId: bId,
          processId: pId,
          reason: reason || 'Manual shift capacity addition'
        });
      }

      if (onAssignmentModified) {
        onAssignmentModified();
      }
      onClose();
    } catch (err) {
      console.error('Manual assignment error:', err);
      setError(err.response?.data?.message || 'Failed to update assignment. A hard constraint violation may have been triggered.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-[#202024] border border-white/15 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-[#9CA3AF] hover:text-white transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Title */}
        <div className="flex items-center gap-2.5 mb-4">
          <div className={`p-2.5 rounded-xl border ${isRemove ? 'bg-rose-500/20 border-rose-500/40 text-rose-400' : 'bg-[#950740]/20 border-[#950740]/30 text-[#FF4D6D]'}`}>
            {isReplace && <ArrowRightLeft className="w-5 h-5" />}
            {isAdd && <UserPlus className="w-5 h-5" />}
            {isRemove && <Trash2 className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">
              {isReplace && 'Swap / Replace Assigned Specialist'}
              {isAdd && (isUnassignedSlot ? 'Assign Specialist to Open Slot' : 'Assign Specialist to Brand & Shift')}
              {isRemove && 'Remove Specialist From Roster'}
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Instant human control with automatic integrity revalidation.
            </p>
          </div>
        </div>

        {/* Mode Switcher Tabs (For existing assignments) */}
        {assignment?.id && !isUnassignedSlot && (
          <div className="flex items-center gap-1.5 p-1 bg-[#1A1A1D] rounded-xl border border-white/10 mb-4">
            <button
              type="button"
              onClick={() => {
                setCurrentMode('REPLACE');
                setError(null);
              }}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                currentMode === 'REPLACE'
                  ? 'bg-[#950740] text-white shadow'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Swap / Replace</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCurrentMode('REMOVE');
                setError(null);
              }}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                currentMode === 'REMOVE'
                  ? 'bg-[#EF4444] text-white shadow'
                  : 'text-[#9CA3AF] hover:text-rose-400'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove Shift</span>
            </button>
          </div>
        )}

        {/* Existing Slot Info Box */}
        {assignment && (
          <div className="bg-[#1A1A1D] border border-white/10 rounded-xl p-3.5 mb-4 space-y-2 text-xs">
            <div className="flex items-center justify-between text-[#C5C5C8]">
              <span className="flex items-center gap-1.5 font-medium">
                <Calendar className="w-3.5 h-3.5 text-[#FF4D6D]" />
                Scheduled Date:
              </span>
              <span className="font-bold text-white">{resolvedDate}</span>
            </div>

            <div className="flex items-center justify-between text-[#C5C5C8]">
              <span className="flex items-center gap-1.5 font-medium">
                <Building2 className="w-3.5 h-3.5 text-[#FF4D6D]" />
                Brand & Process:
              </span>
              <span className="font-bold text-white">
                {assignment.brand_name} • <span className="text-[#FF4D6D]">{assignment.process_name}</span>
              </span>
            </div>

            <div className="flex items-center justify-between text-[#C5C5C8]">
              <span className="flex items-center gap-1.5 font-medium">
                <UserCheck className="w-3.5 h-3.5 text-[#FF4D6D]" />
                Assigned Specialist:
              </span>
              <span className="font-bold text-[#FF4D6D]">{currentSpecialistName}</span>
            </div>
          </div>
        )}

        {/* Removal Warning Box */}
        {isRemove && (
          <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs space-y-1 mb-4">
            <div className="font-bold flex items-center gap-1.5 text-rose-400">
              <AlertTriangle className="w-4 h-4" />
              <span>Confirm Shift Removal</span>
            </div>
            <p className="text-white/80 leading-relaxed text-[11px]">
              Removing <strong>{currentSpecialistName}</strong> from this shift on <strong>{resolvedDate}</strong> will leave this slot unassigned. The constraint engine will immediately re-evaluate coverage requirements and flag any resulting coverage gap.
            </p>
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="mb-4 p-3 bg-[#950740]/20 border border-[#950740] rounded-xl flex items-start gap-2 text-xs text-[#FFC4D1]">
            <ShieldAlert className="w-4 h-4 text-[#FF4D6D] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold uppercase tracking-wider text-white">Constraint Violation Blocked</div>
              <div className="mt-0.5">{error}</div>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {currentMode === 'ADD' && (
            <>
              {/* Date Input */}
              <div>
                <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
                  Shift Date *
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              {/* Brand Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
                  Target D2C Brand *
                </label>
                <select
                  value={selectedBrandId}
                  onChange={(e) => setSelectedBrandId(e.target.value)}
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">Select D2C Brand...</option>
                  {brands.map(b => (
                    <option key={b.id} value={b.id}>{b.name} ({b.code}) - {b.operating_calendar}</option>
                  ))}
                </select>
              </div>

              {/* Process Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
                  Operational Process Queue *
                </label>
                <select
                  value={selectedProcessId}
                  onChange={(e) => setSelectedProcessId(e.target.value)}
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">Select Process...</option>
                  {processes.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                  ))}
                </select>
              </div>
            </>
          )}

          {!isRemove && (
            <div>
              <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
                {currentMode === 'REPLACE' ? 'Select Replacement Specialist *' : 'Select Specialist to Assign *'}
              </label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                disabled={fetchingData}
                required
                className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="">
                  {fetchingData ? 'Loading available workforce...' : 'Select active specialist...'}
                </option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employee_id}) — {emp.pod_name || 'Operations'}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Reason / Notes */}
          <div>
            <label className="block text-[11px] font-semibold text-[#C5C5C8] uppercase tracking-wider mb-1.5">
              Adjustment Justification / Notes
            </label>
            <input
              type="text"
              placeholder={isRemove ? 'e.g. Employee requested leave / client shutdown' : currentMode === 'REPLACE' ? 'e.g. Leave collision backup' : 'e.g. Unstaffed queue capacity addition'}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-[#1A1A1D] border border-white/15 focus:border-[#FF4D6D] focus:outline-none rounded-xl px-3 py-2 text-xs text-white placeholder:text-neutral-500"
            />
          </div>

          {/* Submit Actions */}
          <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-white/10">
            <div>
              {isReplace && assignment?.id && (
                <button
                  type="button"
                  onClick={() => {
                    setCurrentMode('REMOVE');
                    setError(null);
                  }}
                  disabled={loading}
                  className="px-3 py-2 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                  title="Remove specialist from this shift"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Shift</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 bg-[#1A1A1D] hover:bg-[#2A2A2E] text-white/80 rounded-xl text-xs font-semibold transition border border-white/10 cursor-pointer"
              >
                Cancel
              </button>
              {isRemove ? (
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-[#EF4444] hover:bg-[#DC2626] text-white rounded-xl text-xs font-bold shadow-lg shadow-rose-900/40 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{loading ? 'Removing...' : 'Confirm Remove Shift'}</span>
                </button>
              ) : (
                <GlowButton
                  type="submit"
                  disabled={loading || fetchingData}
                  variant="crimson"
                  size="sm"
                  icon={loading ? RefreshCw : Check}
                >
                  {loading ? 'Processing...' : isReplace ? 'Swap Specialist' : 'Assign Specialist'}
                </GlowButton>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

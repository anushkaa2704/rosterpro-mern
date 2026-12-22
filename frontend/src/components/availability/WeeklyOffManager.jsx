import React, { useState, useEffect } from 'react';
import { 
  Calendar, 
  Clock, 
  RotateCcw, 
  CheckCircle, 
  Plus, 
  Trash2, 
  Edit3, 
  User, 
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { weeklyOffApi, employeeManagementApi } from '../../services/api';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function WeeklyOffManager({ currentUser, employees = [] }) {
  const isAdmin = currentUser?.role === 'ADMIN';
  const isPodLead = currentUser?.role === 'POD_LEAD';

  const [selectedUserId, setSelectedUserId] = useState(
    isAdmin || isPodLead ? (employees[0]?.id || currentUser?.id) : currentUser?.id
  );
  const [weeklyOffs, setWeeklyOffs] = useState([]);
  const [targetEmployee, setTargetEmployee] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    off_type: 'FIXED',
    day_of_week: 0, // Sunday
    pattern: '',
    effective_from: new Date().toISOString().slice(0, 10),
    effective_to: '',
    notes: '',
    replace_existing: false
  });

  const fetchWeeklyOffs = async () => {
    if (!selectedUserId) return;
    setLoading(true);
    try {
      const res = await weeklyOffApi.getWeeklyOffs(selectedUserId);
      if (res.data?.success) {
        setWeeklyOffs(res.data.weeklyOffs || []);
        setTargetEmployee(res.data.employee || null);
      }
    } catch (err) {
      console.error('Failed to fetch weekly offs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeeklyOffs();
  }, [selectedUserId]);

  const handleConfigure = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setMessage(null);

    try {
      const res = await weeklyOffApi.configureWeeklyOff(selectedUserId, formData);
      if (res.data?.success) {
        setMessage({ type: 'success', text: res.data.message });
        setIsModalOpen(false);
        fetchWeeklyOffs();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to configure weekly off.'
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to remove this weekly off schedule?')) return;
    try {
      const res = await weeklyOffApi.deleteWeeklyOff(id);
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Weekly off schedule removed.' });
        fetchWeeklyOffs();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to remove weekly off.'
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[#8F2232]/20 border border-[#C3073F]/30 text-[#C3073F]">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-wide">Weekly Off Management</h2>
              <p className="text-xs text-neutral-400">
                Configure fixed rest days (e.g. Wednesday), multiple off days, or rotational cycle schedules
              </p>
            </div>
          </div>
        </div>

        {/* Employee selector for Admin / Pod Lead */}
        {(isAdmin || isPodLead) && employees.length > 0 && (
          <div className="flex items-center gap-3 self-start md:self-auto">
            <span className="text-xs text-neutral-400 font-medium">Select Employee:</span>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(parseInt(e.target.value, 10))}
              className="bg-[#1A1A1D] border border-[#4E4E50]/50 text-xs text-white rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#C3073F]"
            >
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.employee_id})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {message && (
        <div className={`p-4 rounded-xl border flex items-center justify-between ${
          message.type === 'success'
            ? 'bg-emerald-950/40 border-emerald-800/50 text-emerald-300'
            : 'bg-rose-950/40 border-rose-800/50 text-rose-300'
        }`}>
          <div className="flex items-center gap-2 text-xs font-medium">
            {message.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-xs hover:underline">Dismiss</button>
        </div>
      )}

      {/* Target Employee Info & Add Action */}
      <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#4E4E50]/30">
          <div>
            <h3 className="text-sm font-bold text-white">
              Weekly Off Schedules for {targetEmployee?.name || 'Selected Employee'}
            </h3>
            <p className="text-xs text-neutral-400">
              Employee-level configuration distinct from brand operating calendars
            </p>
          </div>

          {isAdmin && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#8F2232] to-[#C3073F] hover:from-[#950740] hover:to-[#e00849] text-white text-xs font-semibold rounded-lg shadow-lg shadow-[#8F2232]/20 transition-all self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Configure Schedule</span>
            </button>
          )}
        </div>

        {/* Weekly Off Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1A1A1D] text-neutral-400 border-b border-[#4E4E50]/30">
              <tr>
                <th className="p-3 font-semibold">Off Type</th>
                <th className="p-3 font-semibold">Day / Cycle Pattern</th>
                <th className="p-3 font-semibold">Effective Period</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold">Notes</th>
                {isAdmin && <th className="p-3 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4E4E50]/20 text-neutral-300">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-neutral-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#C3073F] mb-2" />
                    <span>Loading weekly off configurations...</span>
                  </td>
                </tr>
              ) : weeklyOffs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-neutral-500">
                    No weekly off schedule configured for this employee.
                  </td>
                </tr>
              ) : (
                weeklyOffs.map((wo) => (
                  <tr key={wo.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="p-3 font-semibold text-white">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#4E4E50]/30 text-neutral-200">
                        {wo.off_type}
                      </span>
                    </td>
                    <td className="p-3 font-medium text-white">
                      {wo.off_type === 'ROTATIONAL' ? (
                        <div className="flex items-center gap-1.5 text-indigo-400">
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{wo.pattern || 'Rotational Pattern'}</span>
                        </div>
                      ) : (
                        <span className="text-white font-bold">{wo.day_name || DAY_NAMES[wo.day_of_week]}</span>
                      )}
                    </td>
                    <td className="p-3 font-mono text-[11px] text-neutral-300">
                      From {wo.effective_from} {wo.effective_to ? `to ${wo.effective_to}` : '(Ongoing)'}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        wo.is_active 
                          ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40' 
                          : 'bg-neutral-800 text-neutral-500'
                      }`}>
                        {wo.is_active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="p-3 text-neutral-400 italic">
                      {wo.notes || '—'}
                    </td>
                    {isAdmin && (
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleDelete(wo.id)}
                          className="p-1 text-neutral-400 hover:text-rose-400 transition"
                          title="Delete Schedule"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Configure Weekly Off Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-[#4E4E50]/60 rounded-xl p-6 max-w-md w-full shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-[#4E4E50]/30 pb-3">
              <h3 className="text-base font-bold text-white">Configure Weekly Off Schedule</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-neutral-400 hover:text-white font-bold p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleConfigure} className="mt-4 space-y-4">
              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Off Type</label>
                <select
                  value={formData.off_type}
                  onChange={(e) => setFormData({ ...formData, off_type: e.target.value })}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  <option value="FIXED">Fixed Day of Week</option>
                  <option value="MULTIPLE_FIXED">Multiple Fixed Days (Second Day)</option>
                  <option value="ROTATIONAL">Rotational Cycle</option>
                </select>
              </div>

              {['FIXED', 'MULTIPLE_FIXED'].includes(formData.off_type) ? (
                <div>
                  <label className="text-xs text-neutral-400 block mb-1 font-medium">Day of the Week</label>
                  <select
                    value={formData.day_of_week}
                    onChange={(e) => setFormData({ ...formData, day_of_week: parseInt(e.target.value, 10) })}
                    className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  >
                    {DAY_NAMES.map((name, idx) => (
                      <option key={idx} value={idx}>{name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="text-xs text-neutral-400 block mb-1 font-medium">Rotation Pattern / Cycle</label>
                  <input
                    type="text"
                    value={formData.pattern}
                    onChange={(e) => setFormData({ ...formData, pattern: e.target.value })}
                    placeholder="e.g. 6 Days On / 2 Days Off - Group B"
                    className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#C3073F]"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-neutral-400 block mb-1 font-medium">Effective From</label>
                  <input
                    type="date"
                    value={formData.effective_from}
                    onChange={(e) => setFormData({ ...formData, effective_from: e.target.value })}
                    className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs text-neutral-400 block mb-1 font-medium">Effective To (Optional)</label>
                  <input
                    type="date"
                    value={formData.effective_to}
                    onChange={(e) => setFormData({ ...formData, effective_to: e.target.value })}
                    className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Notes / Context</label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="e.g. Approved shift preference"
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#C3073F]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="replace_existing"
                  checked={formData.replace_existing}
                  onChange={(e) => setFormData({ ...formData, replace_existing: e.target.checked })}
                  className="w-4 h-4 accent-[#C3073F]"
                />
                <label htmlFor="replace_existing" className="text-xs text-neutral-300">
                  Deactivate previous active weekly off schedules
                </label>
              </div>

              <div className="pt-3 border-t border-[#4E4E50]/30 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-[#4E4E50]/30 hover:bg-[#4E4E50]/50 text-white text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-gradient-to-r from-[#8F2232] to-[#C3073F] hover:from-[#950740] hover:to-[#e00849] text-white text-xs font-semibold rounded-lg shadow-lg disabled:opacity-50 transition"
                >
                  {actionLoading ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


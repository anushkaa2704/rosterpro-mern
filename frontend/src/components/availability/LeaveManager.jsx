import React, { useState, useEffect } from 'react';
import { 
  Calendar, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  Plus, 
  Trash2, 
  Filter, 
  RefreshCw,
  Info,
  ShieldAlert,
  ArrowRight
} from 'lucide-react';
import { leaveApi, compoffApi } from '../../services/api';

const STATUS_BADGES = {
  PENDING: 'bg-amber-950/60 text-amber-400 border border-amber-800/50',
  APPROVED: 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/50',
  REJECTED: 'bg-rose-950/60 text-rose-400 border border-rose-800/50',
  CANCELLED: 'bg-neutral-800 text-neutral-400 border border-neutral-700'
};

export default function LeaveManager({ currentUser, onLeaveUpdated }) {
  const [leaves, setLeaves] = useState([]);
  const [balances, setBalances] = useState([]);
  const [compoffBalance, setCompoffBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    leave_type: 'CASUAL',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    is_half_day: false,
    half_day_period: 'FIRST_HALF',
    reason: ''
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [leavesRes, balancesRes, compoffRes] = await Promise.all([
        leaveApi.getLeaves({ status: statusFilter || undefined }),
        leaveApi.getBalances(currentUser?.id),
        compoffApi.getBalance(currentUser?.id)
      ]);

      if (leavesRes.data?.success) setLeaves(leavesRes.data.leaves || []);
      if (balancesRes.data?.success) setBalances(balancesRes.data.balances || []);
      if (compoffRes.data?.success) setCompoffBalance(compoffRes.data.summary || null);
    } catch (err) {
      console.error('Failed to load leave data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [statusFilter]);

  // Compute duration
  const getRequestedDuration = () => {
    if (formData.is_half_day) return 0.5;
    if (!formData.start_date || !formData.end_date) return 0;
    const s = new Date(formData.start_date);
    const e = new Date(formData.end_date);
    if (s > e) return 0;
    return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
  };

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setMessage(null);

    const duration = getRequestedDuration();
    if (duration <= 0) {
      setMessage({ type: 'error', text: 'Start date cannot be after end date.' });
      setActionLoading(false);
      return;
    }

    try {
      const res = await leaveApi.applyLeave({
        ...formData,
        userId: currentUser?.id
      });

      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Leave request submitted successfully!' });
        setIsApplyModalOpen(false);
        setFormData({
          leave_type: 'CASUAL',
          start_date: new Date().toISOString().slice(0, 10),
          end_date: new Date().toISOString().slice(0, 10),
          is_half_day: false,
          half_day_period: 'FIRST_HALF',
          reason: ''
        });
        fetchData();
        if (onLeaveUpdated) onLeaveUpdated();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to submit leave request.'
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveLeave = async (leaveId) => {
    setActionLoading(true);
    try {
      const res = await leaveApi.approveLeave(leaveId, 'Approved by Super Admin.');
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Leave request approved successfully!' });
        fetchData();
        if (onLeaveUpdated) onLeaveUpdated();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to approve leave request.'
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelLeave = async (leaveId) => {
    if (!window.confirm('Are you sure you want to cancel this leave request?')) return;
    try {
      const res = await leaveApi.cancelLeave(leaveId);
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Leave request cancelled successfully.' });
        fetchData();
        if (onLeaveUpdated) onLeaveUpdated();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to cancel leave request.'
      });
    }
  };

  const currentDuration = getRequestedDuration();
  const selectedBalance = balances.find(b => b.leave_type === formData.leave_type);

  return (
    <div className="space-y-6">
      {/* Messages */}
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

      {/* Header and Apply Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-5 shadow-xl">
        <div>
          <h2 className="text-xl font-bold text-white tracking-wide">Leave Management & Quotas</h2>
          <p className="text-xs text-neutral-400">
            Track annual allowances, submit leave requests with balance validation, and review status
          </p>
        </div>

        <button
          onClick={() => setIsApplyModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#8F2232] to-[#C3073F] hover:from-[#950740] hover:to-[#e00849] text-white text-xs font-semibold rounded-lg shadow-lg shadow-[#8F2232]/20 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Apply for Leave</span>
        </button>
      </div>

      {/* Leave Balance Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {balances.map(b => (
          <div key={b.id} className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-4 shadow-lg hover:border-[#8F2232]/60 transition-colors">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-neutral-300 uppercase tracking-wider">{b.policy_name || b.leave_type}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded font-semibold ${b.is_paid ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40' : 'bg-neutral-800 text-neutral-400'}`}>
                {b.is_paid ? 'PAID' : 'UNPAID'}
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-3">
              <span className="text-2xl font-black text-white">{b.remaining_days}</span>
              <span className="text-xs text-neutral-400">/ {b.allocated_days} days left</span>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-[#1A1A1D] h-2 rounded-full overflow-hidden mb-3 border border-[#4E4E50]/30">
              <div 
                className="bg-gradient-to-r from-[#8F2232] to-[#C3073F] h-full transition-all"
                style={{ width: `${Math.min(100, Math.max(0, ((b.allocated_days - b.remaining_days) / (b.allocated_days || 1)) * 100))}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-neutral-400 pt-2 border-t border-[#4E4E50]/20">
              <span>Used: <strong className="text-white">{b.used_days}</strong></span>
              <span>Pending: <strong className="text-amber-400">{b.pending_days}</strong></span>
            </div>
          </div>
        ))}

        {/* Comp-Off Balance Card */}
        {compoffBalance && (
          <div className="bg-[#121214] border border-cyan-800/40 rounded-xl p-4 shadow-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider">Compensatory Off</span>
              <span className="text-[10px] px-2 py-0.5 rounded font-semibold bg-cyan-950/60 text-cyan-400 border border-cyan-800/40">
                ACTIVE
              </span>
            </div>

            <div className="flex items-baseline gap-2 mb-3">
              <span className="text-2xl font-black text-white">{compoffBalance.availableBalance}</span>
              <span className="text-xs text-neutral-400">earned days ready to use</span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-neutral-400 pt-3 border-t border-[#4E4E50]/20">
              <span>Earned: <strong className="text-white">{compoffBalance.totalEarned}</strong></span>
              <span>Used: <strong className="text-white">{compoffBalance.totalUsed}</strong></span>
              <span>Expired: <strong className="text-neutral-500">{compoffBalance.totalExpired}</strong></span>
            </div>
          </div>
        )}
      </div>

      {/* Leave Requests Table Card */}
      <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-[#4E4E50]/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#C3073F]" />
            <h3 className="text-sm font-bold text-white">Leave Application History</h3>
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-neutral-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-[#1A1A1D] border border-[#4E4E50]/50 text-xs text-white rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#C3073F]"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1A1A1D] text-neutral-400 border-b border-[#4E4E50]/30">
              <tr>
                <th className="p-3 font-semibold">Employee</th>
                <th className="p-3 font-semibold">Type</th>
                <th className="p-3 font-semibold">Dates</th>
                <th className="p-3 font-semibold">Duration</th>
                <th className="p-3 font-semibold">Reason</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4E4E50]/20 text-neutral-300">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-neutral-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#C3073F] mb-2" />
                    <span>Loading leave requests...</span>
                  </td>
                </tr>
              ) : leaves.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-neutral-500">
                    No leave requests found for the selected filter.
                  </td>
                </tr>
              ) : (
                leaves.map((leave) => {
                  const isOwner = currentUser?.id === leave.user_id;
                  const isAdmin = currentUser?.role === 'ADMIN';
                  const canCancel = (isOwner && leave.status === 'PENDING') || (isAdmin && ['PENDING', 'APPROVED'].includes(leave.status));

                  return (
                    <tr key={leave.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-3 font-medium text-white">
                        <div>{leave.employee_name}</div>
                        <div className="text-[10px] text-neutral-500">{leave.employee_id} {leave.pod_name ? `• ${leave.pod_name}` : ''}</div>
                      </td>
                      <td className="p-3">
                        <span className="font-semibold text-white">{leave.leave_type_name || leave.leave_type}</span>
                        {leave.is_half_day && (
                          <span className="block text-[10px] text-amber-400">Half-Day ({leave.half_day_period})</span>
                        )}
                      </td>
                      <td className="p-3 font-mono text-[11px] text-neutral-300">
                        {leave.start_date} {leave.start_date !== leave.end_date ? `to ${leave.end_date}` : ''}
                      </td>
                      <td className="p-3 font-semibold text-white">
                        {leave.duration_days} {leave.duration_days === 1 ? 'day' : 'days'}
                      </td>
                      <td className="p-3 max-w-[200px] truncate" title={leave.reason}>
                        {leave.reason || '—'}
                      </td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${STATUS_BADGES[leave.status] || 'bg-neutral-800'}`}>
                          {leave.status}
                        </span>
                        {leave.approver_name && leave.status !== 'PENDING' && (
                          <div className="text-[10px] text-neutral-500 mt-0.5">By {leave.approver_name}</div>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isAdmin && ['PENDING', 'RECOMMENDED'].includes(leave.status) && (
                            <button
                              onClick={() => handleApproveLeave(leave.id)}
                              disabled={actionLoading}
                              className="px-3 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-semibold transition flex items-center gap-1 shadow-sm"
                              title="Final Approve Leave"
                            >
                              Approve
                            </button>
                          )}
                          {canCancel && (
                            <button
                              onClick={() => handleCancelLeave(leave.id)}
                              className="p-1 text-neutral-400 hover:text-rose-400 transition"
                              title="Cancel Leave Request"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Apply Leave Modal */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-[#4E4E50]/60 rounded-xl p-6 max-w-lg w-full shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-[#4E4E50]/30 pb-3">
              <div className="flex items-center gap-2 text-white">
                <Calendar className="w-5 h-5 text-[#C3073F]" />
                <h3 className="text-base font-bold">Apply for Leave</h3>
              </div>
              <button 
                onClick={() => setIsApplyModalOpen(false)}
                className="text-neutral-400 hover:text-white text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="mt-4 space-y-4">
              {/* Leave Type */}
              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Leave Policy / Type</label>
                <select
                  value={formData.leave_type}
                  onChange={(e) => setFormData({ ...formData, leave_type: e.target.value })}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  <option value="CASUAL">Casual Leave (Paid)</option>
                  <option value="SICK">Sick Leave (Paid)</option>
                  <option value="EARNED">Earned / Annual Leave (Paid)</option>
                  <option value="COMP_OFF">Compensatory Off</option>
                  <option value="UNPAID">Unpaid Leave (LWP)</option>
                </select>

                {selectedBalance && formData.leave_type !== 'UNPAID' && (
                  <div className="text-[11px] text-neutral-400 mt-1 flex items-center gap-2">
                    <span>Remaining Balance: <strong className="text-emerald-400">{selectedBalance.remaining_days} days</strong></span>
                    <span>•</span>
                    <span>Pending Requests: <strong className="text-amber-400">{selectedBalance.pending_days} days</strong></span>
                  </div>
                )}
              </div>

              {/* Half-Day Toggle */}
              <div className="flex items-center justify-between p-3 bg-[#1A1A1D] border border-[#4E4E50]/40 rounded-lg">
                <div>
                  <span className="text-xs font-semibold text-white block">Half-Day Leave</span>
                  <span className="text-[10px] text-neutral-400">Request 0.5 day for a morning or afternoon shift</span>
                </div>
                <input
                  type="checkbox"
                  checked={formData.is_half_day}
                  onChange={(e) => {
                    const isHalf = e.target.checked;
                    setFormData({
                      ...formData,
                      is_half_day: isHalf,
                      end_date: isHalf ? formData.start_date : formData.end_date
                    });
                  }}
                  className="w-4 h-4 accent-[#C3073F]"
                />
              </div>

              {/* Half-day period selector */}
              {formData.is_half_day && (
                <div>
                  <label className="text-xs text-neutral-400 block mb-1 font-medium">Half-Day Period</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, half_day_period: 'FIRST_HALF' })}
                      className={`p-2 text-xs rounded-lg border font-medium transition ${
                        formData.half_day_period === 'FIRST_HALF'
                          ? 'bg-[#8F2232]/30 border-[#C3073F] text-white'
                          : 'bg-[#1A1A1D] border-[#4E4E50]/40 text-neutral-400 hover:text-white'
                      }`}
                    >
                      First Half (Morning)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, half_day_period: 'SECOND_HALF' })}
                      className={`p-2 text-xs rounded-lg border font-medium transition ${
                        formData.half_day_period === 'SECOND_HALF'
                          ? 'bg-[#8F2232]/30 border-[#C3073F] text-white'
                          : 'bg-[#1A1A1D] border-[#4E4E50]/40 text-neutral-400 hover:text-white'
                      }`}
                    >
                      Second Half (Afternoon)
                    </button>
                  </div>
                </div>
              )}

              {/* Date pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-neutral-400 block mb-1 font-medium">Start Date</label>
                  <input
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => {
                      const newStart = e.target.value;
                      setFormData({
                        ...formData,
                        start_date: newStart,
                        end_date: formData.is_half_day ? newStart : (formData.end_date < newStart ? newStart : formData.end_date)
                      });
                    }}
                    className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                    required
                  />
                </div>

                {!formData.is_half_day && (
                  <div>
                    <label className="text-xs text-neutral-400 block mb-1 font-medium">End Date</label>
                    <input
                      type="date"
                      value={formData.end_date}
                      min={formData.start_date}
                      onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                      className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                      required
                    />
                  </div>
                )}
              </div>

              {/* Calculated duration banner */}
              <div className="p-3 bg-[#1A1A1D] border border-[#4E4E50]/40 rounded-lg flex items-center justify-between text-xs">
                <span className="text-neutral-400">Total Duration:</span>
                <span className="font-bold text-[#C3073F]">
                  {currentDuration} {currentDuration === 1 ? 'day' : 'days'}
                </span>
              </div>

              {/* Reason */}
              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Reason for Leave</label>
                <textarea
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  placeholder="Provide details about your leave request..."
                  rows={3}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#C3073F]"
                  required
                />
              </div>

              <div className="pt-3 border-t border-[#4E4E50]/30 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="px-4 py-2 bg-[#4E4E50]/30 hover:bg-[#4E4E50]/50 text-white text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading || currentDuration <= 0}
                  className="px-5 py-2 bg-gradient-to-r from-[#8F2232] to-[#C3073F] hover:from-[#950740] hover:to-[#e00849] text-white text-xs font-semibold rounded-lg shadow-lg disabled:opacity-50 transition"
                >
                  {actionLoading ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


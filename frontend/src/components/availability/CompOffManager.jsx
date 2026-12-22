import React, { useState, useEffect } from 'react';
import { 
  Award, 
  Clock, 
  Calendar, 
  Plus, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  RefreshCw,
  Layers,
  ArrowUpRight,
  ArrowDownLeft,
  Check,
  X
} from 'lucide-react';
import { compoffApi } from '../../services/api';

export default function CompOffManager({ currentUser, brands = [] }) {
  const isAdmin = currentUser?.role === 'ADMIN';
  const isPodLead = currentUser?.role === 'POD_LEAD';

  const [summary, setSummary] = useState(null);
  const [earnings, setEarnings] = useState([]);
  const [usages, setUsages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState(null);

  // Modals
  const [isEarnModalOpen, setIsEarnModalOpen] = useState(false);
  const [isUseModalOpen, setIsUseModalOpen] = useState(false);

  // Forms
  const [earnForm, setEarnForm] = useState({
    worked_date: new Date().toISOString().slice(0, 10),
    days_earned: 1.0,
    brand_id: brands[0]?.id || '',
    reason: ''
  });

  const [useForm, setUseForm] = useState({
    compoff_earning_id: '',
    requested_date: new Date().toISOString().slice(0, 10),
    days_used: 1.0,
    reason: ''
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await compoffApi.getBalance(currentUser?.id);
      if (res.data?.success) {
        setSummary(res.data.summary);
        setEarnings(res.data.earnings || []);
        setUsages(res.data.usages || []);
        if (res.data.earnings && res.data.earnings.length > 0) {
          const validEarning = res.data.earnings.find(e => e.status === 'APPROVED');
          if (validEarning) setUseForm(prev => ({ ...prev, compoff_earning_id: validEarning.id }));
        }
      }
    } catch (err) {
      console.error('Failed to load comp-off records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleEarnSubmit = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setMessage(null);

    try {
      const res = await compoffApi.requestEarning({
        ...earnForm,
        userId: currentUser?.id
      });
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Comp-off earning request submitted for approval.' });
        setIsEarnModalOpen(false);
        setEarnForm({
          worked_date: new Date().toISOString().slice(0, 10),
          days_earned: 1.0,
          brand_id: brands[0]?.id || '',
          reason: ''
        });
        fetchData();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to submit comp-off earning request.'
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleUseSubmit = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setMessage(null);

    try {
      const res = await compoffApi.requestUsage({
        ...useForm,
        userId: currentUser?.id
      });
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Comp-off redemption request submitted successfully.' });
        setIsUseModalOpen(false);
        fetchData();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to submit comp-off redemption request.'
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveEarning = async (id) => {
    try {
      const res = await compoffApi.approveEarning(id, 'Approved credit');
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Comp-off earning credit approved.' });
        fetchData();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to approve earning credit.'
      });
    }
  };

  const handleRejectEarning = async (id) => {
    const comments = window.prompt('Reason for rejection:');
    if (!comments) return;
    try {
      const res = await compoffApi.rejectEarning(id, comments);
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Comp-off earning credit rejected.' });
        fetchData();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to reject earning credit.'
      });
    }
  };

  const handleApproveUsage = async (id) => {
    try {
      const res = await compoffApi.approveUsage(id, 'Approved redemption');
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Comp-off redemption approved.' });
        fetchData();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to approve redemption.'
      });
    }
  };

  const handleCancelUsage = async (id) => {
    if (!window.confirm('Cancel this comp-off request?')) return;
    try {
      const res = await compoffApi.cancelUsage(id);
      if (res.data?.success) {
        setMessage({ type: 'success', text: 'Comp-off request cancelled.' });
        fetchData();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to cancel request.'
      });
    }
  };

  const approvedEarnings = earnings.filter(e => e.status === 'APPROVED');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-cyan-950/40 border border-cyan-800/40 text-cyan-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-wide">Compensatory Off (Comp-Off) Ledger</h2>
              <p className="text-xs text-neutral-400">
                Track earned compensatory rest credits for extra shifts, validate 90-day expiry, and redeem leave
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={() => setIsEarnModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1A1A1D] hover:bg-[#4E4E50]/40 border border-[#4E4E50]/50 text-white text-xs font-semibold rounded-lg transition"
          >
            <ArrowUpRight className="w-4 h-4 text-emerald-400" />
            <span>Claim Earning</span>
          </button>

          <button
            onClick={() => setIsUseModalOpen(true)}
            disabled={!summary || summary.availableBalance <= 0}
            className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-[#8F2232] to-[#C3073F] hover:from-[#950740] hover:to-[#e00849] text-white text-xs font-semibold rounded-lg shadow-lg disabled:opacity-50 transition"
          >
            <ArrowDownLeft className="w-4 h-4 text-white" />
            <span>Redeem Comp-Off</span>
          </button>
        </div>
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

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121214] border border-cyan-800/40 rounded-xl p-4 shadow-lg">
          <span className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider block mb-1">Available to Redeem</span>
          <div className="text-3xl font-black text-white">{summary?.availableBalance ?? 0} <span className="text-xs text-neutral-400 font-normal">day(s)</span></div>
          <p className="text-[11px] text-neutral-400 mt-2">Active, approved & unexpired</p>
        </div>

        <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-4 shadow-lg">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Total Earned</span>
          <div className="text-3xl font-black text-white">{summary?.totalEarned ?? 0} <span className="text-xs text-neutral-400 font-normal">day(s)</span></div>
          <p className="text-[11px] text-neutral-400 mt-2">Cumulative approved shifts</p>
        </div>

        <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-4 shadow-lg">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Total Redeemed</span>
          <div className="text-3xl font-black text-white">{summary?.totalUsed ?? 0} <span className="text-xs text-neutral-400 font-normal">day(s)</span></div>
          <p className="text-[11px] text-neutral-400 mt-2">Approved days taken as off</p>
        </div>

        <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-4 shadow-lg">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Expired / Forfeited</span>
          <div className="text-3xl font-black text-neutral-400">{summary?.totalExpired ?? 0} <span className="text-xs text-neutral-500 font-normal">day(s)</span></div>
          <p className="text-[11px] text-neutral-500 mt-2">Past 90-day validity window</p>
        </div>
      </div>

      {/* Ledgers Section: Earnings & Usages */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Earnings Ledger */}
        <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-[#4E4E50]/30 flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-emerald-400" />
              <span>Earnings Ledger ({earnings.length})</span>
            </h3>
            <span className="text-[10px] text-neutral-400">90-Day Policy Expiry</span>
          </div>

          <div className="overflow-x-auto max-h-[450px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1A1A1D] text-neutral-400 border-b border-[#4E4E50]/30 sticky top-0">
                <tr>
                  <th className="p-3 font-semibold">Worked Date</th>
                  <th className="p-3 font-semibold">Days</th>
                  <th className="p-3 font-semibold">Expiry</th>
                  <th className="p-3 font-semibold">Status</th>
                  {(isAdmin || isPodLead) && <th className="p-3 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4E4E50]/20 text-neutral-300">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-neutral-400">
                      Loading earnings records...
                    </td>
                  </tr>
                ) : earnings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-neutral-500">
                      No comp-off earning records.
                    </td>
                  </tr>
                ) : (
                  earnings.map((e) => (
                    <tr key={e.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-3 font-medium text-white">
                        <div>{e.worked_date}</div>
                        <div className="text-[10px] text-neutral-400 truncate max-w-[140px]">{e.reason}</div>
                      </td>
                      <td className="p-3 font-bold text-white">+{e.days_earned}</td>
                      <td className="p-3 font-mono text-[11px] text-neutral-300">{e.expiry_date || '—'}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          e.status === 'APPROVED' ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40' :
                          e.status === 'PENDING' ? 'bg-amber-950/60 text-amber-400 border border-amber-800/40' :
                          'bg-rose-950/60 text-rose-400 border border-rose-800/40'
                        }`}>
                          {e.status}
                        </span>
                      </td>
                      {(isAdmin || isPodLead) && (
                        <td className="p-3 text-right">
                          {e.status === 'PENDING' && currentUser?.id !== e.user_id && (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleApproveEarning(e.id)}
                                className="p-1 bg-emerald-950 hover:bg-emerald-900 text-emerald-400 rounded transition"
                                title="Approve Credit"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleRejectEarning(e.id)}
                                className="p-1 bg-rose-950 hover:bg-rose-900 text-rose-400 rounded transition"
                                title="Reject Credit"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Usages / Redemptions Ledger */}
        <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-[#4E4E50]/30 flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <ArrowDownLeft className="w-4 h-4 text-cyan-400" />
              <span>Redemption Usages ({usages.length})</span>
            </h3>
            <span className="text-[10px] text-neutral-400">Scheduled Time-Off</span>
          </div>

          <div className="overflow-x-auto max-h-[450px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1A1A1D] text-neutral-400 border-b border-[#4E4E50]/30 sticky top-0">
                <tr>
                  <th className="p-3 font-semibold">Requested Date</th>
                  <th className="p-3 font-semibold">Days</th>
                  <th className="p-3 font-semibold">Reason</th>
                  <th className="p-3 font-semibold">Status</th>
                  <th className="p-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4E4E50]/20 text-neutral-300">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-neutral-400">
                      Loading redemption records...
                    </td>
                  </tr>
                ) : usages.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-neutral-500">
                      No comp-off redemption records.
                    </td>
                  </tr>
                ) : (
                  usages.map((u) => {
                    const isPending = u.status === 'PENDING';
                    const canCancel = isPending || (isAdmin && u.status === 'APPROVED');

                    return (
                      <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="p-3 font-mono font-medium text-white">{u.requested_date}</td>
                        <td className="p-3 font-bold text-cyan-300">-{u.days_used}</td>
                        <td className="p-3 text-neutral-400 truncate max-w-[140px]">{u.reason || '—'}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            u.status === 'APPROVED' ? 'bg-cyan-950/60 text-cyan-400 border border-cyan-800/40' :
                            u.status === 'PENDING' ? 'bg-amber-950/60 text-amber-400 border border-amber-800/40' :
                            'bg-neutral-800 text-neutral-500'
                          }`}>
                            {u.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {(isAdmin || isPodLead) && isPending && currentUser?.id !== u.user_id && (
                              <button
                                onClick={() => handleApproveUsage(u.id)}
                                className="p-1 bg-emerald-950 hover:bg-emerald-900 text-emerald-400 rounded transition"
                                title="Approve Redemption"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canCancel && (
                              <button
                                onClick={() => handleCancelUsage(u.id)}
                                className="p-1 text-neutral-400 hover:text-rose-400 transition"
                                title="Cancel Request"
                              >
                                <X className="w-3.5 h-3.5" />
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
      </div>

      {/* Claim Earning Modal */}
      {isEarnModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-[#4E4E50]/60 rounded-xl p-6 max-w-md w-full shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-[#4E4E50]/30 pb-3">
              <h3 className="text-base font-bold text-white">Claim Comp-Off Earning</h3>
              <button onClick={() => setIsEarnModalOpen(false)} className="text-neutral-400 hover:text-white font-bold p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleEarnSubmit} className="mt-4 space-y-4">
              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Worked Date (Weekly Off / Holiday)</label>
                <input
                  type="date"
                  value={earnForm.worked_date}
                  onChange={(e) => setEarnForm({ ...earnForm, worked_date: e.target.value })}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Days Earned</label>
                <select
                  value={earnForm.days_earned}
                  onChange={(e) => setEarnForm({ ...earnForm, days_earned: parseFloat(e.target.value) })}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  <option value={1.0}>1.0 Full Day Credit</option>
                  <option value={0.5}>0.5 Half Day Credit</option>
                </select>
              </div>

              {brands.length > 0 && (
                <div>
                  <label className="text-xs text-neutral-400 block mb-1 font-medium">Supported Brand (Optional)</label>
                  <select
                    value={earnForm.brand_id}
                    onChange={(e) => setEarnForm({ ...earnForm, brand_id: e.target.value })}
                    className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  >
                    <option value="">Select Brand</option>
                    {brands.map(b => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Reason / Incident Context</label>
                <textarea
                  value={earnForm.reason}
                  onChange={(e) => setEarnForm({ ...earnForm, reason: e.target.value })}
                  placeholder="e.g. Covered holiday shift during flash sale promotion"
                  rows={3}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#C3073F]"
                  required
                />
              </div>

              <div className="pt-3 border-t border-[#4E4E50]/30 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEarnModalOpen(false)}
                  className="px-4 py-2 bg-[#4E4E50]/30 hover:bg-[#4E4E50]/50 text-white text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 bg-gradient-to-r from-[#8F2232] to-[#C3073F] text-white text-xs font-semibold rounded-lg shadow-lg disabled:opacity-50 transition"
                >
                  {actionLoading ? 'Submitting...' : 'Submit Earning Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Redeem Usage Modal */}
      {isUseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-[#4E4E50]/60 rounded-xl p-6 max-w-md w-full shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-[#4E4E50]/30 pb-3">
              <h3 className="text-base font-bold text-white">Redeem Compensatory Off</h3>
              <button onClick={() => setIsUseModalOpen(false)} className="text-neutral-400 hover:text-white font-bold p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleUseSubmit} className="mt-4 space-y-4">
              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Select Approved Credit</label>
                <select
                  value={useForm.compoff_earning_id}
                  onChange={(e) => setUseForm({ ...useForm, compoff_earning_id: e.target.value })}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  required
                >
                  <option value="">Choose an approved credit record...</option>
                  {approvedEarnings.map(e => (
                    <option key={e.id} value={e.id}>
                      Worked {e.worked_date} • {e.days_earned} day(s) (Expires: {e.expiry_date})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Requested Off Date</label>
                <input
                  type="date"
                  value={useForm.requested_date}
                  onChange={(e) => setUseForm({ ...useForm, requested_date: e.target.value })}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Days to Redeem</label>
                <select
                  value={useForm.days_used}
                  onChange={(e) => setUseForm({ ...useForm, days_used: parseFloat(e.target.value) })}
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  <option value={1.0}>1.0 Full Day Off</option>
                  <option value={0.5}>0.5 Half Day Off</option>
                </select>
              </div>

              <div>
                <label className="text-xs text-neutral-400 block mb-1 font-medium">Reason</label>
                <input
                  type="text"
                  value={useForm.reason}
                  onChange={(e) => setUseForm({ ...useForm, reason: e.target.value })}
                  placeholder="e.g. Taking rest day after continuous weekend work"
                  className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#C3073F]"
                  required
                />
              </div>

              <div className="pt-3 border-t border-[#4E4E50]/30 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsUseModalOpen(false)}
                  className="px-4 py-2 bg-[#4E4E50]/30 hover:bg-[#4E4E50]/50 text-white text-xs font-semibold rounded-lg transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading || !useForm.compoff_earning_id}
                  className="px-5 py-2 bg-gradient-to-r from-[#8F2232] to-[#C3073F] text-white text-xs font-semibold rounded-lg shadow-lg disabled:opacity-50 transition"
                >
                  {actionLoading ? 'Submitting...' : 'Confirm Redemption'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


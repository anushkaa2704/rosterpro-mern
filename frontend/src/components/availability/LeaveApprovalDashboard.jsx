import React, { useState, useEffect } from 'react';
import { 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  Clock, 
  User, 
  Calendar, 
  Layers, 
  RefreshCw, 
  ShieldAlert,
  Info,
  Check,
  X,
  Eye
} from 'lucide-react';
import { leaveApi, availabilityApi, podLeadApi } from '../../services/api';

export default function LeaveApprovalDashboard({ currentUser, onDecisionMade }) {
  const [pendingLeaves, setPendingLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [coverageImpact, setCoverageImpact] = useState(null);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [comments, setComments] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const fetchPendingLeaves = async () => {
    setLoading(true);
    try {
      const res = await leaveApi.getLeaves({ status: 'PENDING' });
      if (res.data?.success) {
        setPendingLeaves(res.data.leaves || []);
      }
    } catch (err) {
      console.error('Failed to load pending leaves:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingLeaves();
  }, []);

  const handleSelectLeave = async (leave) => {
    setSelectedLeave(leave);
    setComments('');
    setCoverageLoading(true);
    setCoverageImpact(null);

    try {
      const res = await availabilityApi.previewCoverageImpact({
        leaveId: leave.id,
        userId: leave.user_id,
        startDate: leave.start_date,
        endDate: leave.end_date
      });
      if (res.data?.success) {
        setCoverageImpact(res.data);
      }
    } catch (err) {
      console.error('Failed to preview coverage impact:', err);
    } finally {
      setCoverageLoading(false);
    }
  };

  const handleDecision = async (decision) => {
    if (!selectedLeave) return;
    setActionLoading(true);
    setFeedback(null);

    const isPodLead = currentUser?.role === 'POD_LEAD';

    try {
      let res;
      if (isPodLead) {
        res = await podLeadApi.recommendLeave(selectedLeave.id, decision, comments || `Recommended ${decision} by Pod Lead.`);
      } else {
        const apiCall = decision === 'APPROVE' 
          ? leaveApi.approveLeave(selectedLeave.id, comments)
          : leaveApi.rejectLeave(selectedLeave.id, comments);
        res = await apiCall;
      }

      if (res.data?.success) {
        setFeedback({
          type: 'success',
          text: isPodLead
            ? `Recommendation recorded and escalated to Super Admin.`
            : `Leave request #${selectedLeave.id} ${decision === 'APPROVE' ? 'approved' : 'rejected'} successfully.`
        });
        setSelectedLeave(null);
        fetchPendingLeaves();
        if (onDecisionMade) onDecisionMade();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || `Failed to process decision.`
      });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[#8F2232]/20 border border-[#C3073F]/30 text-[#C3073F]">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-wide">Leave Approval & Coverage Dashboard</h2>
              <p className="text-xs text-neutral-400">
                {currentUser?.role === 'ADMIN' 
                  ? 'Organization-wide leave approval queue with real-time staffing deficit previews' 
                  : `Approval queue for your assigned pod (${currentUser?.podName || 'Pod members'})`}
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={fetchPendingLeaves}
          className="p-2 bg-[#1A1A1D] hover:bg-[#4E4E50]/30 border border-[#4E4E50]/50 text-neutral-300 hover:text-white rounded-lg transition flex items-center gap-2 text-xs font-semibold self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Queue ({pendingLeaves.length})</span>
        </button>
      </div>

      {feedback && (
        <div className={`p-4 rounded-xl border flex items-center justify-between ${
          feedback.type === 'success'
            ? 'bg-emerald-950/40 border-emerald-800/50 text-emerald-300'
            : 'bg-rose-950/40 border-rose-800/50 text-rose-300'
        }`}>
          <div className="flex items-center gap-2 text-xs font-medium">
            {feedback.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            <span>{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-xs hover:underline">Dismiss</button>
        </div>
      )}

      {/* Main Review Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pending Requests Queue List */}
        <div className="lg:col-span-5 bg-[#121214] border border-[#4E4E50]/40 rounded-xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-[#4E4E50]/30 flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Pending Queue ({pendingLeaves.length})
            </h3>
            <span className="text-[10px] text-neutral-400">Select an item to preview impact</span>
          </div>

          <div className="divide-y divide-[#4E4E50]/20 max-h-[600px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-neutral-400">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#C3073F] mb-2" />
                <span>Checking approval queue...</span>
              </div>
            ) : pendingLeaves.length === 0 ? (
              <div className="p-8 text-center text-neutral-500 text-xs">
                <CheckCircle className="w-6 h-6 mx-auto text-emerald-500/50 mb-2" />
                <span>All clear! No pending leave requests requiring review.</span>
              </div>
            ) : (
              pendingLeaves.map((leave) => {
                const isSelected = selectedLeave?.id === leave.id;
                const isSelf = currentUser?.id === leave.user_id;

                return (
                  <div
                    key={leave.id}
                    onClick={() => handleSelectLeave(leave)}
                    className={`p-4 cursor-pointer transition-colors ${
                      isSelected 
                        ? 'bg-[#8F2232]/20 border-l-4 border-l-[#C3073F]' 
                        : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white text-xs">{leave.employee_name}</div>
                        <div className="text-[10px] text-neutral-400">
                          {leave.employee_id} {leave.pod_name ? `• ${leave.pod_name}` : ''}
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-amber-950/60 text-amber-400 border border-amber-800/50">
                        {leave.leave_type}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-xs text-neutral-300">
                      <span className="font-mono text-[11px]">{leave.start_date} {leave.start_date !== leave.end_date ? `to ${leave.end_date}` : ''}</span>
                      <span className="font-bold text-white">{leave.duration_days} {leave.duration_days === 1 ? 'day' : 'days'}</span>
                    </div>

                    {leave.reason && (
                      <p className="mt-1 text-[11px] text-neutral-400 truncate italic">
                        "{leave.reason}"
                      </p>
                    )}

                    {isSelf && (
                      <span className="mt-2 inline-block text-[10px] text-rose-400 font-semibold">
                        ⚠️ Self-request (Approval prohibited)
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Impact Preview & Decision Panel */}
        <div className="lg:col-span-7 bg-[#121214] border border-[#4E4E50]/40 rounded-xl p-6 shadow-xl">
          {selectedLeave ? (
            <div className="space-y-5">
              {/* Request Summary Card */}
              <div className="bg-[#1A1A1D] border border-[#4E4E50]/40 rounded-xl p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-neutral-400">Leave Request Details</span>
                    <h3 className="text-base font-bold text-white mt-0.5">{selectedLeave.employee_name}</h3>
                    <p className="text-xs text-neutral-400">
                      {selectedLeave.employee_id} • {selectedLeave.pod_name || 'Organization'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-mono font-semibold text-neutral-300 block">
                      {selectedLeave.start_date} {selectedLeave.start_date !== selectedLeave.end_date ? `to ${selectedLeave.end_date}` : ''}
                    </span>
                    <span className="text-xs font-bold text-[#C3073F]">
                      Duration: {selectedLeave.duration_days} day(s) {selectedLeave.is_half_day ? `(${selectedLeave.half_day_period})` : ''}
                    </span>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-[#4E4E50]/30 text-xs">
                  <span className="text-neutral-400 block mb-0.5 font-medium">Stated Reason:</span>
                  <div className="text-neutral-200 bg-[#121214] p-2.5 rounded-lg border border-[#4E4E50]/30 italic">
                    "{selectedLeave.reason || 'No specific reason provided.'}"
                  </div>
                </div>
              </div>

              {/* Coverage Impact Advisory Section */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#C3073F]" />
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                    Staffing & Coverage Impact Preview
                  </h4>
                </div>

                {coverageLoading ? (
                  <div className="p-6 bg-[#1A1A1D] border border-[#4E4E50]/30 rounded-xl text-center text-neutral-400 text-xs">
                    <RefreshCw className="w-4 h-4 animate-spin mx-auto text-[#C3073F] mb-1.5" />
                    <span>Analyzing staffing requirements vs available headcount...</span>
                  </div>
                ) : coverageImpact?.hasWarning ? (
                  <div className="p-4 bg-rose-950/30 border border-rose-800/60 rounded-xl space-y-3">
                    <div className="flex items-start gap-2.5 text-rose-300">
                      <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
                      <div>
                        <span className="font-bold text-xs uppercase tracking-wide block">
                          Coverage Warning: Staffing Deficit Detected!
                        </span>
                        <p className="text-xs text-neutral-300 mt-0.5">
                          Approving this leave drops the available headcount below the required minimum staffing threshold on one or more dates:
                        </p>
                      </div>
                    </div>

                    {/* Impacted items */}
                    <div className="space-y-2 mt-2">
                      {coverageImpact.impactedDates?.map((item, idx) => (
                        <div key={idx} className="bg-[#121214] p-3 rounded-lg border border-rose-900/40 text-xs flex items-center justify-between">
                          <div>
                            <span className="font-semibold text-white">{item.date}</span>
                            <span className="text-neutral-400 ml-2">
                              {item.brandName} • {item.processName}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-rose-400 font-bold">
                              Available: {item.availableHeadcount} / Req: {item.minStaffing}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-950 text-rose-400 border border-rose-800">
                              DEFICIT -{item.deficit}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-emerald-950/20 border border-emerald-800/40 rounded-xl flex items-center gap-3 text-emerald-300 text-xs">
                    <CheckCircle className="w-5 h-5 shrink-0 text-emerald-400" />
                    <div>
                      <span className="font-bold block">Safe to Approve</span>
                      <span>Required staffing thresholds across all assigned brand processes remain fully satisfied.</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Review Comments & Decision Actions */}
              <div className="space-y-3 pt-3 border-t border-[#4E4E50]/30">
                <div>
                  <label className="text-xs text-neutral-400 block mb-1 font-medium">Review Comments / Notes</label>
                  <textarea
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Optional feedback or notes to the employee..."
                    rows={2}
                    className="w-full bg-[#1A1A1D] border border-[#4E4E50]/50 rounded-lg px-3 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[#C3073F]"
                  />
                </div>

                {currentUser?.id === selectedLeave.user_id ? (
                  <div className="p-3 bg-neutral-900 border border-neutral-700 rounded-lg text-xs text-neutral-400 text-center">
                    You cannot approve or reject your own leave request. Another administrator or supervisor must review it.
                  </div>
                ) : (
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleDecision('REJECT')}
                      className="px-4 py-2 bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/60 text-rose-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>{currentUser?.role === 'POD_LEAD' ? 'Recommend Rejection' : 'Reject Request'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleDecision('APPROVE')}
                      className="px-5 py-2 bg-gradient-to-r from-emerald-700 to-emerald-600 hover:from-emerald-600 hover:to-emerald-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shadow-lg shadow-emerald-950/40 transition disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>{currentUser?.role === 'POD_LEAD' ? 'Recommend Approval' : 'Approve (Final)'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center p-8 text-neutral-500">
              <Eye className="w-10 h-10 text-neutral-600 mb-3" />
              <h4 className="text-sm font-semibold text-neutral-400">No Request Selected</h4>
              <p className="text-xs max-w-sm mt-1">
                Select a pending leave request from the queue to view employee balance, stated reasons, and real-time coverage impact.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


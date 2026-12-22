import React, { useState, useEffect } from 'react';
import DashboardLayout from '../components/dashboard/DashboardLayout';
import EmployeeDirectory from '../components/employees/EmployeeDirectory';
import AssignmentManager from '../components/assignments/AssignmentManager';
import AvailabilityCalendar from '../components/availability/AvailabilityCalendar';
import LeaveApprovalDashboard from '../components/availability/LeaveApprovalDashboard';
import LeaveManager from '../components/availability/LeaveManager';
import CompOffManager from '../components/availability/CompOffManager';
import RosterPreviewGrid from '../components/roster/RosterPreviewGrid';
import OperationalAnalyticsView from '../components/analytics/OperationalAnalyticsView';
import ConflictResolutionCenter from '../components/conflicts/ConflictResolutionCenter';
import { useAuth } from '../context/AuthContext';
import { podLeadApi } from '../services/api';
import { getTodayStr, getCurrentMonthStr } from '../lib/utils';
import { 
  Users, 
  Calendar, 
  Clock, 
  Send, 
  CheckCircle, 
  XCircle, 
  Building2, 
  RefreshCw, 
  AlertCircle,
  AlertTriangle,
  BarChart3,
  FileText,
  UserCheck,
  Award,
  Layers
} from 'lucide-react';

export default function PodLeadDashboard() {
  const { user: authUser } = useAuth();
  const [activeTab, setActiveTab] = useState('members');
  const [leaveViewMode, setLeaveViewMode] = useState('approvals');
  const [pod, setPod] = useState(null);
  const [brands, setBrands] = useState([]);
  const [members, setMembers] = useState([]);
  const [roster, setRoster] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [changeRequests, setChangeRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);

  // Change request form state
  const [selectedMember, setSelectedMember] = useState('');
  const [requestDate, setRequestDate] = useState(getTodayStr());
  const [requestedShift, setRequestedShift] = useState('AFTERNOON');
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const fetchPodData = async () => {
    setLoading(true);
    try {
      const currentMonth = getCurrentMonthStr();
      const results = await Promise.allSettled([
        podLeadApi.getMyPod(),
        podLeadApi.getMembers(),
        podLeadApi.getRoster(currentMonth),
        podLeadApi.getLeaves(),
        podLeadApi.getChangeRequests()
      ]);

      const [podRes, membersRes, rosterRes, leavesRes, changesRes] = results;

      if (podRes.status === 'fulfilled' && podRes.value.data?.success) {
        setPod(podRes.value.data.pod);
        setBrands(podRes.value.data.brands || []);
      }
      if (membersRes.status === 'fulfilled' && membersRes.value.data?.success) {
        setMembers(membersRes.value.data.members || []);
      }
      if (rosterRes.status === 'fulfilled' && rosterRes.value.data?.success) {
        setRoster(rosterRes.value.data.schedules || []);
      }
      if (leavesRes.status === 'fulfilled' && leavesRes.value.data?.success) {
        setLeaves(leavesRes.value.data.leaves || []);
      }
      if (changesRes.status === 'fulfilled' && changesRes.value.data?.success) {
        setChangeRequests(changesRes.value.data.changeRequests || []);
      }
    } catch (err) {
      console.error('[PodLeadDashboard] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPodData();
  }, []);

  const handleCreateChangeRequest = async (e) => {
    e.preventDefault();
    if (!selectedMember || !requestReason) {
      setMessage({ type: 'error', text: 'Please select an employee and provide a justification.' });
      return;
    }

    setSubmittingRequest(true);
    try {
      const payload = {
        userId: parseInt(selectedMember),
        date: requestDate,
        proposedShift: requestedShift,
        reason: requestReason
      };
      const res = await podLeadApi.submitChangeRequest(payload);
      if (res.data.success) {
        setMessage({ type: 'success', text: 'Roster swap/change request dispatched to Super Admin.' });
        setRequestReason('');
        fetchPodData();
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to submit request.' });
    } finally {
      setSubmittingRequest(false);
    }
  };

  const tabs = [
    { id: 'members', label: 'Pod Employees', icon: Users, badge: members.length },
    { id: 'assignments', label: 'Brand Assignments', icon: Layers },
    { id: 'roster', label: 'Monthly Roster', icon: Calendar, badge: roster.length },
    { id: 'leaves', label: 'Leave Approvals', icon: Clock, badge: leaves.filter(l => l.status === 'PENDING').length },
    { id: 'conflicts', label: 'Conflict Center', icon: AlertTriangle },
    { id: 'change_request', label: 'Shift Change Requests', icon: Send, badge: changeRequests.length }
  ];

  return (
    <DashboardLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      tabs={tabs}
      title={pod ? `${pod.name}` : 'Pod Leadership Workspace'}
      subtitle={`Supervisory Pod Operations • ${members.length} Assigned Frontline Specialists`}
    >
      {/* Notifications */}
      {message && (
        <div className={`mb-6 p-4 rounded-xl border flex items-center justify-between text-xs font-semibold ${
          message.type === 'success' 
            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300' 
            : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
        }`}>
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-white/60 hover:text-white">✕</button>
        </div>
      )}

      {loading ? (
        <div className="py-24 text-center">
          <div className="w-8 h-8 border-2 border-[#8F2232] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-[#9CA3AF]">Loading scoped pod roster and team data...</p>
        </div>
      ) : (
        <>
          {/* TAB 1: POD ROSTER */}
          {activeTab === 'roster' && (
            <div className="space-y-4">
              {/* Pod Summary Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Assigned Pod</div>
                  <div className="text-lg font-bold text-white mt-1">{pod?.name}</div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">{pod?.code}</div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Pod Team Strength</div>
                  <div className="text-lg font-bold text-emerald-400 mt-1">{members.length} Specialists</div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">100% active assignments</div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Brands Covered</div>
                  <div className="text-lg font-bold text-white mt-1">{brands.length} D2C Brands</div>
                  <div className="text-[11px] text-[#FF4D6D] mt-0.5">
                    {brands.map(b => b.code).join(', ')}
                  </div>
                </div>
              </div>

              {/* Intelligent Pod Roster Schedule Matrix */}
              <RosterPreviewGrid isPodLeadScoped={true} />
            </div>
          )}

          {/* TAB: POD SCOPED ANALYTICS (Phase 6) */}
          {activeTab === 'analytics' && (
            <OperationalAnalyticsView isPodLeadScoped={true} />
          )}

          {/* TAB: POD SCOPED CONFLICT RESOLUTION CENTER (Phase 6) */}
          {activeTab === 'conflicts' && (
            <ConflictResolutionCenter isPodLeadScoped={true} />
          )}

          {/* TAB: POD EMPLOYEES DIRECTORY (POD-SCOPED) */}
          {activeTab === 'members' && (
            <EmployeeDirectory isPodLeadScoped={true} />
          )}

          {/* TAB: BRAND ASSIGNMENTS (Pod Lead can assign pod members to brands & processes) */}
          {activeTab === 'assignments' && (
            <AssignmentManager />
          )}

          {/* TAB: AVAILABILITY MATRIX */}
          {activeTab === 'availability' && (
            <AvailabilityCalendar 
              pods={pod ? [pod] : []} 
              brands={brands} 
              currentUser={authUser} 
            />
          )}

          {/* TAB: LEAVE APPROVALS */}
          {activeTab === 'leaves' && (
            <div className="space-y-6">
              <div className="flex items-center gap-2 bg-[#1A1A1D] border border-[#4E4E50]/40 p-1 rounded-xl w-fit">
                <button
                  onClick={() => setLeaveViewMode('approvals')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition ${
                    leaveViewMode === 'approvals'
                      ? 'bg-gradient-to-r from-[#8F2232] to-[#C3073F] text-white shadow-lg'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Pod Member Requests & Coverage Preview
                </button>
                <button
                  onClick={() => setLeaveViewMode('self')}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition ${
                    leaveViewMode === 'self'
                      ? 'bg-gradient-to-r from-[#8F2232] to-[#C3073F] text-white shadow-lg'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  My Personal Leave & Quotas
                </button>
              </div>

              {leaveViewMode === 'approvals' ? (
                <LeaveApprovalDashboard 
                  currentUser={authUser} 
                  onDecisionMade={fetchPodData} 
                />
              ) : (
                <LeaveManager 
                  currentUser={authUser} 
                  onLeaveUpdated={fetchPodData} 
                />
              )}
            </div>
          )}

          {/* TAB: COMP-OFF LEDGER */}
          {activeTab === 'compoff' && (
            <CompOffManager 
              currentUser={authUser} 
              brands={brands} 
            />
          )}

          {/* TAB 4: ROSTER CHANGE REQUESTS */}
          {activeTab === 'change_request' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Submission Form */}
              <div className="lg:col-span-1 bg-[#222226] border border-white/10 rounded-2xl p-5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-2 flex items-center gap-2">
                  <Send className="w-4 h-4 text-[#FF4D6D]" />
                  Request Shift Adjustment
                </h3>
                <p className="text-xs text-[#9CA3AF] mb-4">
                  Submit emergency swaps or operational shift reallocations to Super Admin.
                </p>

                <form onSubmit={handleCreateChangeRequest} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Affected Pod Member</label>
                    <select
                      value={selectedMember}
                      onChange={(e) => setSelectedMember(e.target.value)}
                      required
                      className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                    >
                      <option value="">Select Employee...</option>
                      {members.map(m => (
                        <option key={m.id} value={m.id}>{m.name} ({m.process_code || 'CS'})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Target Date</label>
                    <input
                      type="date"
                      value={requestDate}
                      onChange={(e) => setRequestDate(e.target.value)}
                      required
                      className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Proposed Shift</label>
                    <select
                      value={requestedShift}
                      onChange={(e) => setRequestedShift(e.target.value)}
                      className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                    >
                      <option value="MORNING">Morning (07:00 - 15:30)</option>
                      <option value="AFTERNOON">Afternoon (15:00 - 23:30)</option>
                      <option value="NIGHT">Night (23:00 - 07:30)</option>
                      <option value="WEEKLY_OFF">Weekly Off Swap</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Operational Justification</label>
                    <textarea
                      rows="3"
                      value={requestReason}
                      onChange={(e) => setRequestReason(e.target.value)}
                      placeholder="e.g. Surge in NDR backlog for Brand Lumina requires evening coverage..."
                      required
                      className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl p-3 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingRequest}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#950740] to-[#C3073F] text-white text-xs font-bold uppercase tracking-wider hover:from-[#800536] hover:to-[#a80636] transition-all cursor-pointer disabled:opacity-50"
                  >
                    {submittingRequest ? 'Submitting...' : 'Submit to Admin'}
                  </button>
                </form>
              </div>

              {/* Request History */}
              <div className="lg:col-span-2 bg-[#222226] border border-white/10 rounded-2xl p-5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-2">Change Request History</h3>
                <p className="text-xs text-[#9CA3AF] mb-4">Past swap and reallocation requests initiated for this pod.</p>

                <div className="space-y-3">
                  {changeRequests.map(cr => (
                    <div key={cr.id} className="p-3.5 rounded-xl bg-[#1A1A1D] border border-white/10 flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-xs">{cr.employee_name}</span>
                          <span className="text-[11px] text-[#9CA3AF]">on {cr.target_date}</span>
                        </div>
                        <div className="text-xs text-[#D1D5DB] mt-1">
                          Proposed: <span className="text-[#FF85A1] font-semibold">{cr.proposed_shift_type}</span>
                        </div>
                        <div className="text-[11px] text-[#9CA3AF] mt-1 italic">"{cr.reason}"</div>
                      </div>

                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        cr.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-300' :
                        cr.status === 'REJECTED' ? 'bg-rose-500/20 text-rose-300' :
                        'bg-amber-500/20 text-amber-300'
                      }`}>
                        {cr.status}
                      </span>
                    </div>
                  ))}

                  {changeRequests.length === 0 && (
                    <p className="text-xs text-[#9CA3AF] py-6 text-center">No prior change requests filed.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
}


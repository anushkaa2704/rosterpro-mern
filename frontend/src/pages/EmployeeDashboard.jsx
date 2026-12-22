import React, { useState, useEffect } from 'react';
import DashboardLayout from '../components/dashboard/DashboardLayout';
import AvailabilityCalendar from '../components/availability/AvailabilityCalendar';
import LeaveManager from '../components/availability/LeaveManager';
import CompOffManager from '../components/availability/CompOffManager';
import RosterPreviewGrid from '../components/roster/RosterPreviewGrid';
import { useAuth } from '../context/AuthContext';
import { employeeApi } from '../services/api';
import { getTodayStr, getCurrentMonthStr } from '../lib/utils';
import { 
  Calendar, 
  Clock, 
  User, 
  Building2, 
  Send, 
  CheckCircle, 
  AlertCircle, 
  FileText,
  Sliders,
  Sparkles,
  Award
} from 'lucide-react';

export default function EmployeeDashboard() {
  const { user: authUser } = useAuth();
  const [activeTab, setActiveTab] = useState('availability');
  const [profile, setProfile] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [roster, setRoster] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);

  // Leave submission modal/form state
  const [leaveType, setLeaveType] = useState('CASUAL');
  const [startDate, setStartDate] = useState(getTodayStr());
  const [endDate, setEndDate] = useState(getTodayStr());
  const [reason, setReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);

  // Preferred off state
  const [preferredOff, setPreferredOff] = useState('SUNDAY');

  const fetchEmployeeData = async () => {
    setLoading(true);
    try {
      const currentMonth = getCurrentMonthStr();
      const results = await Promise.allSettled([
        employeeApi.getProfile(),
        employeeApi.getMyRoster(currentMonth),
        employeeApi.getMyLeaves(),
        employeeApi.getAvailability()
      ]);

      const [profileRes, rosterRes, leavesRes, availRes] = results;

      if (profileRes.status === 'fulfilled' && profileRes.value.data?.success) {
        setProfile(profileRes.value.data.profile);
        setAssignments(profileRes.value.data.assignments || []);
      }
      if (rosterRes.status === 'fulfilled' && rosterRes.value.data?.success) {
        setRoster(rosterRes.value.data.schedules || []);
      }
      if (leavesRes.status === 'fulfilled' && leavesRes.value.data?.success) {
        setLeaves(leavesRes.value.data.leaves || []);
      }
      if (availRes.status === 'fulfilled' && availRes.value.data?.success) {
        setAvailability(availRes.value.data.records || []);
      }
    } catch (err) {
      console.error('[EmployeeDashboard] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployeeData();
  }, []);

  const handleSubmitLeave = async (e) => {
    e.preventDefault();
    if (!startDate || !endDate || !reason) {
      setMessage({ type: 'error', text: 'Please fill in all leave request fields.' });
      return;
    }

    setSubmittingLeave(true);
    try {
      const res = await employeeApi.submitLeave({
        leaveType,
        startDate,
        endDate,
        reason
      });

      if (res.data.success) {
        setMessage({ type: 'success', text: 'Leave application submitted! It is now forwarded to your Pod Lead for recommendation.' });
        setReason('');
        fetchEmployeeData();
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to submit leave.' });
    } finally {
      setSubmittingLeave(false);
    }
  };

  const tabs = [
    { id: 'availability', label: 'Availability Matrix', icon: Calendar },
    { id: 'leaves', label: 'My Leaves & Quotas', icon: FileText, badge: leaves.filter(l => l.status === 'PENDING').length },
    { id: 'compoff', label: 'Comp-Off Ledger', icon: Award },
    { id: 'roster', label: 'My Monthly Roster', icon: Clock, badge: roster.length },
    { id: 'assignment', label: 'Brand & Process Detail', icon: Building2 }
  ];

  const getShiftBadge = (type) => {
    switch (type) {
      case 'MORNING':
        return (
          <div className="flex flex-col">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 w-fit">
              MORNING SHIFT
            </span>
            <span className="text-[11px] text-[#9CA3AF] mt-0.5">07:00 – 15:30</span>
          </div>
        );
      case 'AFTERNOON':
        return (
          <div className="flex flex-col">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 w-fit">
              AFTERNOON SHIFT
            </span>
            <span className="text-[11px] text-[#9CA3AF] mt-0.5">15:00 – 23:30</span>
          </div>
        );
      case 'NIGHT':
        return (
          <div className="flex flex-col">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 w-fit">
              NIGHT SHIFT
            </span>
            <span className="text-[11px] text-[#9CA3AF] mt-0.5">23:00 – 07:30</span>
          </div>
        );
      case 'WEEKLY_OFF':
        return (
          <div className="flex flex-col">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-[#9CA3AF] border border-white/15 w-fit">
              WEEKLY OFF
            </span>
            <span className="text-[11px] text-[#9CA3AF] mt-0.5">Mandatory Rest Day</span>
          </div>
        );
      case 'LEAVE':
        return (
          <div className="flex flex-col">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#8F2232]/40 text-[#FF85A1] border border-[#C3073F]/40 w-fit">
              APPROVED LEAVE
            </span>
            <span className="text-[11px] text-[#9CA3AF] mt-0.5">Excused Absence</span>
          </div>
        );
      default:
        return <span>{type}</span>;
    }
  };

  return (
    <DashboardLayout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      tabs={tabs}
      title={profile ? `Welcome, ${profile.name}` : 'Employee Portal'}
      subtitle="Frontline Operations Specialist Self-Service Hub"
    >
      {/* Alert Notification Toast */}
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
          <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-[#9CA3AF]">Loading your personal shift roster and assignments...</p>
        </div>
      ) : (
        <>
          {/* TAB 1: MY MONTHLY ROSTER */}
          {activeTab === 'roster' && (
            <div className="space-y-4">
              {/* Profile Card Summary */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">My Employment Info</div>
                  <div className="text-sm font-bold text-white mt-1 flex items-center gap-1.5">
                    <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-white/10 text-white font-bold">
                      {profile?.employee_id || 'EMP-1001'}
                    </span>
                    <span className="truncate">{profile?.designation || 'Customer Support Specialist'}</span>
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">Pod: {profile?.pod_name || 'Pod Alpha'} (Lead: {profile?.pod_lead_name || 'Priya Sharma'})</div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Dedicated Brand</div>
                  <div className="text-base font-bold text-white mt-1">
                    {assignments[0]?.brand_name || 'Lumina Skin'}
                  </div>
                  <div className="text-[11px] text-emerald-400 font-semibold">100% Dedicated Allocation</div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Process Responsibility</div>
                  <div className="text-base font-bold text-[#FF85A1] mt-1">
                    {assignments[0]?.process_name || 'Customer Support (CS)'}
                  </div>
                  <div className="text-[11px] text-[#9CA3AF]">SLA Compliant</div>
                </div>

                <div className="p-4 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[11px] font-semibold text-[#9CA3AF] uppercase">Monthly Shifts</div>
                  <div className="text-base font-bold text-white mt-1">{roster.length} Days Scheduled</div>
                  <div className="text-[11px] text-emerald-400">November 2026 Complete</div>
                </div>
              </div>

              {/* Interactive Personal Roster Schedule Matrix */}
              <RosterPreviewGrid isEmployeeScoped={true} />
            </div>
          )}

          {/* TAB: AVAILABILITY MATRIX */}
          {activeTab === 'availability' && (
            <AvailabilityCalendar 
              currentUser={authUser} 
            />
          )}

          {/* TAB: MY LEAVES & QUOTAS */}
          {activeTab === 'leaves' && (
            <LeaveManager 
              currentUser={authUser} 
              onLeaveUpdated={fetchEmployeeData} 
            />
          )}

          {/* TAB: COMP-OFF LEDGER */}
          {activeTab === 'compoff' && (
            <CompOffManager 
              currentUser={authUser} 
            />
          )}

          {/* TAB 4: BRAND & PROCESS SOP */}
          {activeTab === 'assignment' && (
            <div className="space-y-4">
              <div className="bg-[#222226] p-5 rounded-2xl border border-white/10">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white mb-1">
                  Primary Assignment: {assignments[0]?.brand_name || 'Lumina Skin'}
                </h3>
                <p className="text-xs text-[#9CA3AF]">
                  Directly responsible for maintaining SLA targets and frontline resolution standards.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
                  <div className="p-3.5 rounded-xl bg-[#1A1A1D] border border-white/5">
                    <div className="text-[10px] text-[#9CA3AF] uppercase font-semibold">Operating Calendar</div>
                    <div className="text-xs font-bold text-white mt-1">{assignments[0]?.operating_calendar || '365_DAYS'}</div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#1A1A1D] border border-white/5">
                    <div className="text-[10px] text-[#9CA3AF] uppercase font-semibold">Process Queue</div>
                    <div className="text-xs font-bold text-[#FF85A1] mt-1">{assignments[0]?.process_name || 'Customer Support'}</div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#1A1A1D] border border-white/5">
                    <div className="text-[10px] text-[#9CA3AF] uppercase font-semibold">Allocation Model</div>
                    <div className="text-xs font-bold text-emerald-400 mt-1">{assignments[0]?.assignment_type || 'DEDICATED'}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
}


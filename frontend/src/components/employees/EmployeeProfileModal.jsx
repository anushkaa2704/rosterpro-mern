import React, { useState, useEffect } from 'react';
import { employeeManagementApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { 
  X, 
  User, 
  Building2, 
  Briefcase, 
  Calendar, 
  Clock, 
  MapPin, 
  Phone, 
  Mail, 
  ShieldCheck, 
  Layers, 
  Activity, 
  CheckCircle, 
  AlertCircle 
} from 'lucide-react';

export default function EmployeeProfileModal({ isOpen, onClose, employeeId }) {
  const { user: currentUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    if (isOpen && employeeId) {
      setLoading(true);
      employeeManagementApi.getEmployeeById(employeeId)
        .then(res => {
          if (res.data.success) {
            setProfile(res.data.employee);
          }
        })
        .catch(err => {
          console.error('[EmployeeProfileModal] Error:', err);
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen, employeeId]);

  if (!isOpen) return null;

  const getShiftBadge = (type) => {
    switch (type) {
      case 'MORNING':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">MORNING (07-15:30)</span>;
      case 'AFTERNOON':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">AFTERNOON (15-23:30)</span>;
      case 'NIGHT':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">NIGHT (23-07:30)</span>;
      case 'WEEKLY_OFF':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-[#9CA3AF] border border-white/15">WEEKLY OFF</span>;
      case 'LEAVE':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#8F2232]/40 text-[#FF85A1] border border-[#C3073F]/40">LEAVE</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/5 text-white/50">{type}</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-3xl my-8 bg-[#202024] border border-white/10 rounded-2xl shadow-2xl overflow-hidden font-sans">
        
        {/* Header Profile Banner */}
        <div className="p-6 bg-gradient-to-r from-[#1A1A1D] via-[#24242A] to-[#1A1A1D] border-b border-white/10 relative">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {loading ? (
            <div className="py-8 text-center">
              <div className="w-6 h-6 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-xs text-[#9CA3AF]">Loading employee record from relational database...</p>
            </div>
          ) : profile ? (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#8F2232] to-[#C3073F] flex items-center justify-center text-lg font-bold text-white shadow-xl shadow-[#C3073F]/20">
                  {profile.name ? profile.name.split(' ').map(n => n[0]).join('') : 'EM'}
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-xl font-bold text-white tracking-tight">{profile.name}</h2>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/10 text-white/80 font-bold">
                      {profile.employee_id || `ID #${profile.id}`}
                    </span>
                  </div>
                  <p className="text-xs text-[#D1D5DB] mt-0.5">{profile.designation} • {profile.department}</p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5 flex items-center gap-2">
                    <span>{profile.email}</span>
                    {profile.phone && <span>• {profile.phone}</span>}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-1.5">
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold w-fit ${
                  profile.status === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                  profile.status === 'INACTIVE' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                  'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}>
                  {profile.status}
                </span>
                <span className="text-[11px] text-[#9CA3AF]">
                  Joined: {profile.joining_date || 'N/A'}
                </span>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-rose-400">Employee profile not found.</div>
          )}
        </div>

        {/* Tab Navigation */}
        {profile && (
          <div className="flex items-center gap-1 px-6 bg-[#1A1A1D] border-b border-white/10 overflow-x-auto scrollbar-none">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all cursor-pointer ${
                activeTab === 'overview'
                  ? 'border-[#C3073F] text-white'
                  : 'border-transparent text-[#9CA3AF] hover:text-white'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('assignments')}
              className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all cursor-pointer ${
                activeTab === 'assignments'
                  ? 'border-[#C3073F] text-white'
                  : 'border-transparent text-[#9CA3AF] hover:text-white'
              }`}
            >
              Brand & Process Assignments ({profile.assignments?.length || 0})
            </button>
            <button
              onClick={() => setActiveTab('employment')}
              className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all cursor-pointer ${
                activeTab === 'employment'
                  ? 'border-[#C3073F] text-white'
                  : 'border-transparent text-[#9CA3AF] hover:text-white'
              }`}
            >
              Employment Details
            </button>
            <button
              onClick={() => setActiveTab('activity')}
              className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-all cursor-pointer ${
                activeTab === 'activity'
                  ? 'border-[#C3073F] text-white'
                  : 'border-transparent text-[#9CA3AF] hover:text-white'
              }`}
            >
              Roster & Activity History
            </button>
          </div>
        )}

        {/* Tab Content Body */}
        {profile && (
          <div className="p-6 max-h-[60vh] overflow-y-auto">
            
            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-[#1A1A1D] border border-white/10">
                    <span className="text-[10px] text-[#9CA3AF] uppercase font-bold tracking-wider">Assigned Pod</span>
                    <div className="text-sm font-bold text-white mt-1">{profile.pod_name || 'Unassigned'}</div>
                    <div className="text-[11px] text-emerald-400 mt-0.5">Supervisor: {profile.pod_lead_name || 'Assigned Lead'}</div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#1A1A1D] border border-white/10">
                    <span className="text-[10px] text-[#9CA3AF] uppercase font-bold tracking-wider">Primary Brand</span>
                    <div className="text-sm font-bold text-white mt-1">
                      {profile.assignments?.[0]?.brand_name || 'Floating'}
                    </div>
                    <div className="text-[11px] text-[#FF85A1] mt-0.5">
                      Process: {profile.assignments?.[0]?.process_name || 'Customer Support'}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#1A1A1D] border border-white/10">
                    <span className="text-[10px] text-[#9CA3AF] uppercase font-bold tracking-wider">Workplace</span>
                    <div className="text-sm font-bold text-white mt-1">{profile.work_location || 'Headquarters'}</div>
                    <div className="text-[11px] text-[#9CA3AF] mt-0.5">{profile.employment_type}</div>
                  </div>
                </div>

                {/* Supervisor Details Box */}
                <div className="p-4 rounded-xl bg-[#1A1A1D] border border-white/10 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[#9CA3AF] uppercase font-bold tracking-wider">Direct Pod Supervisor</span>
                    <div className="font-bold text-white text-sm mt-0.5">{profile.pod_lead_name || 'None Assigned'}</div>
                    <div className="text-xs text-[#9CA3AF]">{profile.pod_lead_email || 'supervisor@rosterpro.com'}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#8F2232]/30 text-[#F4978E] border border-[#8F2232]/50">
                    Pod Leadership
                  </span>
                </div>

                {/* Admin Notes Box (Only visible if admin_notes is returned) */}
                {profile.admin_notes && (
                  <div className="p-4 rounded-xl bg-[#950740]/15 border border-[#C3073F]/30">
                    <span className="text-[10px] text-[#FF85A1] uppercase font-bold tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Confidential Administrative Notes (Admin Only)
                    </span>
                    <p className="text-xs text-white/90 mt-1.5 leading-relaxed">{profile.admin_notes}</p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: BRAND & PROCESS ASSIGNMENTS */}
            {activeTab === 'assignments' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">Relational Brand & Process Allocations</h3>
                  <span className="text-[11px] text-[#9CA3AF]">Distinct from daily shift rosters</span>
                </div>

                <div className="bg-[#1A1A1D] border border-white/10 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#141417] text-[#9CA3AF] uppercase text-[10px] border-b border-white/10">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Brand</th>
                        <th className="px-4 py-3 font-semibold">Operating Calendar</th>
                        <th className="px-4 py-3 font-semibold">Process Queue</th>
                        <th className="px-4 py-3 font-semibold">Allocation</th>
                        <th className="px-4 py-3 font-semibold">Role</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {profile.assignments?.map(a => (
                        <tr key={a.id} className="hover:bg-white/5 transition-colors">
                          <td className="px-4 py-3 font-bold text-white">
                            {a.brand_name} <span className="text-[10px] text-white/40">({a.brand_code})</span>
                          </td>
                          <td className="px-4 py-3 text-[#9CA3AF]">{a.operating_calendar}</td>
                          <td className="px-4 py-3">
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#8F2232]/30 text-[#FF85A1]">
                              {a.process_code}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[11px] font-semibold text-white/80">{a.assignment_type}</td>
                          <td className="px-4 py-3">
                            {a.is_primary === 1 ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                PRIMARY
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-[#9CA3AF]">
                                SECONDARY
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-emerald-400 font-bold text-[10px] uppercase">
                            {a.status || 'ACTIVE'}
                          </td>
                        </tr>
                      ))}
                      {(!profile.assignments || profile.assignments.length === 0) && (
                        <tr>
                          <td colSpan="6" className="px-4 py-6 text-center text-xs text-[#9CA3AF]">
                            No brand assignments configured for this employee.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 3: EMPLOYMENT DETAILS */}
            {activeTab === 'employment' && (
              <div className="bg-[#1A1A1D] border border-white/10 rounded-xl p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">Employee ID</span>
                    <span className="font-mono font-bold text-white">{profile.employee_id}</span>
                  </div>
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">Designation</span>
                    <span className="font-bold text-white">{profile.designation}</span>
                  </div>
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">Department</span>
                    <span className="font-bold text-white">{profile.department}</span>
                  </div>
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">Employment Type</span>
                    <span className="font-bold text-white">{profile.employment_type}</span>
                  </div>
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">Work Location</span>
                    <span className="font-bold text-white">{profile.work_location}</span>
                  </div>
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">Date of Joining</span>
                    <span className="font-bold text-white">{profile.joining_date}</span>
                  </div>
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">Account Status</span>
                    <span className="font-bold text-emerald-400">{profile.status}</span>
                  </div>
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">System Role</span>
                    <span className="font-bold text-white">{profile.role}</span>
                  </div>
                  <div>
                    <span className="text-[#9CA3AF] block mb-0.5">Account Created</span>
                    <span className="font-bold text-white">{new Date(profile.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: ACTIVITY & ROSTER HISTORY */}
            {activeTab === 'activity' && (
              <div className="space-y-6">
                {/* Recent Shift Schedules */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-2">November 2026 Shift Schedule (Sample)</h4>
                  <div className="bg-[#1A1A1D] border border-white/10 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-[#141417] text-[#9CA3AF] uppercase text-[10px] border-b border-white/10">
                        <tr>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Shift Type</th>
                          <th className="px-3 py-2">Brand</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {profile.recentRoster?.map(r => (
                          <tr key={r.id} className="hover:bg-white/5">
                            <td className="px-3 py-1.5 font-mono text-white/90">{r.date}</td>
                            <td className="px-3 py-1.5">{getShiftBadge(r.shift_type)}</td>
                            <td className="px-3 py-1.5 text-white/80">{r.brand_name}</td>
                            <td className="px-3 py-1.5 text-emerald-400 font-bold text-[10px]">{r.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Leave History */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-2">Leave Applications History</h4>
                  <div className="space-y-2">
                    {profile.leaveHistory?.map(l => (
                      <div key={l.id} className="p-3 rounded-lg bg-[#1A1A1D] border border-white/10 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-white">{l.leave_type} Leave: {l.start_date} → {l.end_date}</div>
                          <div className="text-[11px] text-[#9CA3AF]">"{l.reason}"</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          l.status === 'APPROVED' ? 'bg-emerald-500/20 text-emerald-300' :
                          l.status === 'REJECTED' ? 'bg-rose-500/20 text-rose-300' :
                          'bg-amber-500/20 text-amber-300'
                        }`}>
                          {l.status}
                        </span>
                      </div>
                    ))}
                    {(!profile.leaveHistory || profile.leaveHistory.length === 0) && (
                      <p className="text-xs text-[#9CA3AF] py-3 text-center bg-[#1A1A1D] rounded-lg">No leave applications on record.</p>
                    )}
                  </div>
                </div>

                {/* Audit Trail (Admin only) */}
                {currentUser?.role === 'ADMIN' && profile.auditHistory && profile.auditHistory.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-2">Audit Trail</h4>
                    <div className="bg-[#1A1A1D] border border-white/10 rounded-xl p-3 space-y-2 max-h-40 overflow-y-auto">
                      {profile.auditHistory.map(al => (
                        <div key={al.id} className="text-[11px] flex items-center justify-between text-[#9CA3AF]">
                          <span>{new Date(al.created_at).toLocaleString()}: <strong className="text-white">{al.action}</strong> by {al.actor_name || 'System'}</span>
                          <span className="text-[10px] text-white/40">{al.details}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>
        )}

        {/* Footer */}
        <div className="p-4 bg-[#1A1A1D] border-t border-white/10 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
          >
            Close Profile
          </button>
        </div>

      </div>
    </div>
  );
}


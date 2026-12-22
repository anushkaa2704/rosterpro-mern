import React, { useState, useEffect } from 'react';
import { brandApi } from '../../services/api';
import { 
  X, 
  Building2, 
  Layers, 
  Users, 
  Calendar, 
  Mail, 
  Phone, 
  ShieldCheck, 
  Clock, 
  CheckCircle2, 
  AlertCircle 
} from 'lucide-react';

export const BrandDetailsModal = ({ isOpen, onClose, brandId, onConfigureCalendar }) => {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('processes'); // 'processes' | 'employees'

  useEffect(() => {
    if (isOpen && brandId) {
      fetchBrandDetails();
    }
  }, [isOpen, brandId]);

  const fetchBrandDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await brandApi.getBrandById(brandId);
      if (res.data.success) {
        setDetails(res.data.brand);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load brand details.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#222226]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#950740]/20 text-[#C3073F] border border-[#C3073F]/30">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">{details?.name || 'Brand Profile'}</h3>
                {details?.code && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-white/10 text-white/80 border border-white/10">
                    {details.code}
                  </span>
                )}
                {details?.status && (
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    details.status === 'ACTIVE'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-zinc-500/20 text-zinc-400 border border-zinc-500/30'
                  }`}>
                    {details.status}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#9CA3AF] mt-0.5">{details?.description || 'D2C Client Brand'}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-20 text-center">
              <div className="w-8 h-8 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-[#9CA3AF]">Loading brand configuration & staff assignments...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          ) : details ? (
            <>
              {/* Quick Stat Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[10px] uppercase font-bold text-[#9CA3AF] tracking-wider">Configured Processes</div>
                  <div className="text-xl font-bold text-white mt-1">{details.processes?.length || 0}</div>
                  <div className="text-[10px] text-emerald-400 mt-0.5 font-semibold">Active operational tracks</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[10px] uppercase font-bold text-[#9CA3AF] tracking-wider">Assigned Employees</div>
                  <div className="text-xl font-bold text-white mt-1">{details.assigned_employee_count || 0}</div>
                  <div className="text-[10px] text-[#9CA3AF] mt-0.5">Headcount allocation</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[10px] uppercase font-bold text-[#9CA3AF] tracking-wider">Operating Contact</div>
                  <div className="text-xs font-semibold text-white mt-1 truncate">{details.contact_email || 'Not Provided'}</div>
                  <div className="text-[10px] text-[#9CA3AF] mt-0.5 truncate">{details.contact_phone || 'No phone'}</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#222226] border border-white/10">
                  <div className="text-[10px] uppercase font-bold text-[#9CA3AF] tracking-wider">SLA Target</div>
                  <div className="text-xl font-bold text-emerald-400 mt-1">100.0%</div>
                  <div className="text-[10px] text-[#9CA3AF] mt-0.5">Zero coverage breach</div>
                </div>
              </div>

              {/* Sub-Tabs */}
              <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                <button
                  onClick={() => setActiveTab('processes')}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTab === 'processes'
                      ? 'bg-[#C3073F] text-white shadow-md shadow-[#C3073F]/20'
                      : 'text-[#9CA3AF] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Configured Processes ({details.processes?.length || 0})</span>
                </button>
                <button
                  onClick={() => setActiveTab('employees')}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTab === 'employees'
                      ? 'bg-[#C3073F] text-white shadow-md shadow-[#C3073F]/20'
                      : 'text-[#9CA3AF] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Assigned Staff ({details.assignedEmployees?.length || 0})</span>
                </button>
              </div>

              {/* TAB CONTENT: PROCESSES */}
              {activeTab === 'processes' && (
                <div className="space-y-3">
                  {details.processes && details.processes.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#222226] text-[#9CA3AF] uppercase text-[10px] tracking-wider border-b border-white/10">
                          <tr>
                            <th className="px-4 py-3">Process</th>
                            <th className="px-3 py-3">Weekly Schedule</th>
                            <th className="px-3 py-3">Hours</th>
                            <th className="px-3 py-3">Staffing Rules</th>
                            <th className="px-3 py-3">Continuous</th>
                            <th className="px-3 py-3">Assigned</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {details.processes.map(proc => (
                            <tr key={proc.brand_process_id} className="hover:bg-white/[0.02] transition-colors">
                              <td className="px-4 py-3">
                                <div className="font-bold text-white flex items-center gap-2">
                                  <span>{proc.process_name}</span>
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-white/10 text-white/70">
                                    {proc.process_code}
                                  </span>
                                </div>
                                <div className="text-[10px] text-[#9CA3AF] mt-0.5 truncate max-w-xs">
                                  {proc.notes || proc.process_description}
                                </div>
                              </td>

                              <td className="px-3 py-3">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  proc.open_days_per_week === 7
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                }`}>
                                  {proc.open_days_per_week === 7 ? '365 Days Open' : `${proc.open_days_per_week || 6} Days / Wk`}
                                </span>
                              </td>

                              <td className="px-3 py-3 font-mono text-[11px] text-[#9CA3AF]">
                                {proc.operating_hours || '09:00 - 18:00'}
                              </td>

                              <td className="px-3 py-3 text-[11px]">
                                <span className="font-semibold text-white">Min: {proc.min_staffing}</span>
                                <span className="text-[#9CA3AF] mx-1">•</span>
                                <span className="text-[#9CA3AF]">Tgt: {proc.target_staffing}</span>
                                {proc.max_staffing && (
                                  <>
                                    <span className="text-[#9CA3AF] mx-1">•</span>
                                    <span className="text-[#9CA3AF]">Max: {proc.max_staffing}</span>
                                  </>
                                )}
                              </td>

                              <td className="px-3 py-3">
                                {proc.continuous_coverage ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#C3073F]/20 text-[#FF85A1] border border-[#C3073F]/30">
                                    24x7 Mandatory
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-[#9CA3AF]">Standard</span>
                                )}
                              </td>

                              <td className="px-3 py-3 font-semibold text-white">
                                {proc.assigned_staff_count || 0} staff
                              </td>

                              <td className="px-4 py-3 text-right">
                                <button
                                  onClick={() => {
                                    if (onConfigureCalendar) onConfigureCalendar(proc.brand_process_id);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white text-[11px] font-semibold transition-colors flex items-center gap-1.5 ml-auto border border-white/10"
                                >
                                  <Calendar className="w-3.5 h-3.5 text-[#C3073F]" />
                                  <span>Calendar</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center rounded-xl bg-[#222226] border border-white/10">
                      <Layers className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2 opacity-50" />
                      <p className="text-xs text-[#9CA3AF]">No operational processes currently attached to this brand.</p>
                    </div>
                  )}
                </div>
              )}

              {/* TAB CONTENT: EMPLOYEES */}
              {activeTab === 'employees' && (
                <div className="space-y-3">
                  {details.assignedEmployees && details.assignedEmployees.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#222226] text-[#9CA3AF] uppercase text-[10px] tracking-wider border-b border-white/10">
                          <tr>
                            <th className="px-4 py-3">Employee</th>
                            <th className="px-3 py-3">Assigned Process</th>
                            <th className="px-3 py-3">Model</th>
                            <th className="px-3 py-3">Role Status</th>
                            <th className="px-3 py-3">Start Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {details.assignedEmployees.map(emp => (
                            <tr key={emp.assignment_id} className="hover:bg-white/[0.02] transition-colors">
                              <td className="px-4 py-3">
                                <div className="font-bold text-white">{emp.name}</div>
                                <div className="text-[10px] text-[#9CA3AF] font-mono">{emp.employee_id} • {emp.email}</div>
                              </td>

                              <td className="px-3 py-3 font-semibold text-white">
                                {emp.process_name} ({emp.process_code})
                              </td>

                              <td className="px-3 py-3">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  emp.assignment_type === 'DEDICATED'
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                    : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                }`}>
                                  {emp.assignment_type}
                                </span>
                              </td>

                              <td className="px-3 py-3">
                                {emp.is_primary ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                    PRIMARY
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-[#9CA3AF]">
                                    SECONDARY
                                  </span>
                                )}
                              </td>

                              <td className="px-3 py-3 font-mono text-[11px] text-[#9CA3AF]">
                                {emp.start_date || 'Active'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center rounded-xl bg-[#222226] border border-white/10">
                      <Users className="w-8 h-8 text-[#9CA3AF] mx-auto mb-2 opacity-50" />
                      <p className="text-xs text-[#9CA3AF]">No employees actively assigned to this brand.</p>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-white/10 bg-[#222226]">
          <span className="text-[11px] text-[#9CA3AF]">RosterPro Brand & SLA Architecture</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default BrandDetailsModal;


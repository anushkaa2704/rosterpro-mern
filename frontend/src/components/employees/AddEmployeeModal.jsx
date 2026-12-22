import React, { useState, useEffect } from 'react';
import { employeeManagementApi, processApi } from '../../services/api';
import { X, UserPlus, Shield, Building2, Layers, Briefcase, Calendar, MapPin, Phone, Mail, User, AlertCircle, Sparkles } from 'lucide-react';

export default function AddEmployeeModal({ isOpen, onClose, onEmployeeCreated, pods = [], brands = [] }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    employeeId: '',
    role: 'EMPLOYEE',
    password: '',
    designation: 'Customer Support Specialist',
    department: 'Customer Experience',
    employmentType: 'FULL_TIME',
    status: 'ACTIVE',
    joiningDate: new Date().toISOString().split('T')[0],
    workLocation: 'Headquarters (Mumbai)',
    adminNotes: '',
    podId: '',
    primaryBrandId: '',
    primaryProcessId: '',
    hasSecondary: false,
    secondaryBrandId: '',
    secondaryProcessId: ''
  });

  const [processes, setProcesses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Set default pod, brand & processes once loaded
  useEffect(() => {
    async function fetchProcesses() {
      try {
        const res = await processApi.getCatalogProcesses();
        if (res.data.success && res.data.processes?.length > 0) {
          setProcesses(res.data.processes);
          setFormData(prev => ({
            ...prev,
            primaryProcessId: prev.primaryProcessId || String(res.data.processes[0].id)
          }));
        }
      } catch (err) {
        console.error('Failed to load processes:', err);
      }
    }
    fetchProcesses();
  }, []);

  useEffect(() => {
    if (pods.length > 0 && !formData.podId) {
      setFormData(prev => ({ ...prev, podId: pods[0].id }));
    }
    if (brands.length > 0 && !formData.primaryBrandId) {
      setFormData(prev => ({ ...prev, primaryBrandId: brands[0].id }));
    }
  }, [pods, brands]);

  if (!isOpen) return null;

  const selectedPod = pods.find(p => p.id === parseInt(formData.podId, 10));

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const isLead = formData.role === 'POD_LEAD';

    if (!formData.name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!formData.email.trim() || !formData.email.includes('@')) {
      setError('A valid corporate email address is required.');
      return;
    }
    if (!formData.podId) {
      setError('Please select an assigned operational pod.');
      return;
    }
    if (!isLead && (!formData.primaryBrandId || !formData.primaryProcessId)) {
      setError('Please configure the primary brand and operational process for the employee.');
      return;
    }

    setLoading(true);
    try {
      const defaultPwd = isLead ? 'PodLead123!' : 'Employee123!';
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        employeeId: formData.employeeId ? formData.employeeId.trim() : undefined,
        role: formData.role,
        password: formData.password ? formData.password.trim() : defaultPwd,
        designation: formData.designation.trim(),
        department: formData.department.trim(),
        employmentType: formData.employmentType,
        status: formData.status,
        joiningDate: formData.joiningDate,
        workLocation: formData.workLocation.trim(),
        adminNotes: formData.adminNotes.trim(),
        podId: parseInt(formData.podId, 10),
        primaryBrandId: !isLead && formData.primaryBrandId ? parseInt(formData.primaryBrandId, 10) : undefined,
        primaryProcessId: !isLead && formData.primaryProcessId ? parseInt(formData.primaryProcessId, 10) : undefined,
        secondaryBrandId: !isLead && formData.hasSecondary && formData.secondaryBrandId ? parseInt(formData.secondaryBrandId, 10) : undefined,
        secondaryProcessId: !isLead && formData.hasSecondary && formData.secondaryProcessId ? parseInt(formData.secondaryProcessId, 10) : undefined
      };

      const res = await employeeManagementApi.createEmployee(payload);
      if (res.data.success) {
        onEmployeeCreated(res.data.employee || res.data.message);
        onClose();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-3xl my-8 bg-[#202024] border border-white/10 rounded-2xl shadow-2xl overflow-hidden font-sans">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 bg-[#1A1A1D]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#950740]/30 border border-[#C3073F]/40 flex items-center justify-center text-[#FF4D6D]">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                {formData.role === 'POD_LEAD' ? 'Create Pod Lead Account' : 'Create Employee Account'}
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Only Admin can create workforce accounts. Saved permanently in database.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/50 flex items-center gap-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Role Selection Box */}
          <div className="p-4 rounded-xl bg-[#1A1A1D] border border-white/10">
            <label className="block text-xs font-bold uppercase tracking-wider text-white mb-2">
              Step 1: Select Account Role (Admin Authority)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label 
                className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition-all ${
                  formData.role === 'EMPLOYEE' 
                    ? 'bg-[#C3073F]/15 border-[#C3073F] text-white shadow-[0_0_15px_rgba(195,7,63,0.25)]' 
                    : 'bg-[#202024] border-white/10 text-[#9CA3AF] hover:border-white/20'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value="EMPLOYEE"
                  checked={formData.role === 'EMPLOYEE'}
                  onChange={(e) => {
                    handleChange(e);
                    if (formData.designation === 'Pod Lead / Supervisor') {
                      setFormData(prev => ({ ...prev, role: 'EMPLOYEE', designation: 'Customer Support Specialist' }));
                    }
                  }}
                  className="hidden"
                />
                <User className="w-5 h-5 text-[#FF4D6D]" />
                <div>
                  <div className="font-bold text-xs text-white">Employee (Specialist)</div>
                  <div className="text-[10px] text-[#9CA3AF]">Frontline roster specialist; can only sign in</div>
                </div>
              </label>

              <label 
                className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition-all ${
                  formData.role === 'POD_LEAD' 
                    ? 'bg-[#8F2232]/30 border-[#FF4D6D] text-white shadow-[0_0_15px_rgba(143,34,50,0.35)]' 
                    : 'bg-[#202024] border-white/10 text-[#9CA3AF] hover:border-white/20'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value="POD_LEAD"
                  checked={formData.role === 'POD_LEAD'}
                  onChange={(e) => {
                    handleChange(e);
                    setFormData(prev => ({ ...prev, role: 'POD_LEAD', designation: 'Pod Lead / Supervisor' }));
                  }}
                  className="hidden"
                />
                <Shield className="w-5 h-5 text-[#F4978E]" />
                <div>
                  <div className="font-bold text-xs text-white">Pod Lead (Supervisor)</div>
                  <div className="text-[10px] text-[#9CA3AF]">Supervises pod roster & leave approvals</div>
                </div>
              </label>
            </div>

            <div className="mt-3 pt-3 border-t border-white/5">
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">
                Account Password <span className="text-[10px] text-[#9CA3AF] font-normal">(Leave blank to use default: {formData.role === 'POD_LEAD' ? 'PodLead123!' : 'Employee123!'})</span>
              </label>
              <input
                type="text"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder={formData.role === 'POD_LEAD' ? 'Default: PodLead123!' : 'Default: Employee123!'}
                className="w-full bg-[#202024] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
              />
            </div>
          </div>

          {/* Section A: Personal Details */}
          <div>
            <div className="flex items-center gap-2 mb-3 pb-1 border-b border-white/5">
              <User className="w-4 h-4 text-[#C3073F]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Section A – Personal Details</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Full Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Aditi Sharma"
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Corporate Email *</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="name@rosterpro.com"
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Phone Number</label>
                <input
                  type="text"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="+91-98200-XXXXX"
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
                />
              </div>
            </div>
          </div>

          {/* Section B: Employment Details */}
          <div>
            <div className="flex items-center gap-2 mb-3 pb-1 border-b border-white/5">
              <Briefcase className="w-4 h-4 text-[#C3073F]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Section B – Employment Details</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">
                  Employee ID <span className="text-[10px] text-[#9CA3AF] font-normal">(Auto-generated if blank)</span>
                </label>
                <input
                  type="text"
                  name="employeeId"
                  value={formData.employeeId}
                  onChange={handleChange}
                  placeholder="Auto (e.g. EMP-1031)"
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Designation</label>
                <input
                  type="text"
                  name="designation"
                  value={formData.designation}
                  onChange={handleChange}
                  placeholder="Customer Support Specialist"
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Department</label>
                <select
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  <option value="Customer Experience">Customer Experience (CX)</option>
                  <option value="Operations">Operations</option>
                  <option value="Retention & Escalations">Retention & Escalations</option>
                  <option value="Logistics & NDR">Logistics & NDR</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Employment Type</label>
                <select
                  name="employmentType"
                  value={formData.employmentType}
                  onChange={handleChange}
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  <option value="FULL_TIME">Full-time Regular</option>
                  <option value="PART_TIME">Part-time (Weekend/Evening)</option>
                  <option value="CONTRACT">Contract Associate</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Date of Joining</label>
                <input
                  type="date"
                  name="joiningDate"
                  value={formData.joiningDate}
                  onChange={handleChange}
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Work Location</label>
                <select
                  name="workLocation"
                  value={formData.workLocation}
                  onChange={handleChange}
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  <option value="Headquarters (Mumbai)">Headquarters (Mumbai)</option>
                  <option value="Bengaluru Hub">Bengaluru Hub</option>
                  <option value="Remote / Hybrid">Remote / Hybrid</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section C: Organizational Assignment */}
          {formData.role === 'POD_LEAD' ? (
            <div className="p-4 rounded-xl bg-[#202024] border border-white/10 space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#F4978E]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">Section C – Pod Supervisory Assignment</h3>
              </div>
              <p className="text-xs text-[#9CA3AF]">
                This Pod Lead will supervise and oversee roster scheduling, team workload, and leave recommendations for the selected operational pod.
              </p>
              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Operational Pod to Supervise *</label>
                <select
                  name="podId"
                  value={formData.podId}
                  onChange={handleChange}
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  {pods.map(pod => (
                    <option key={pod.id} value={pod.id}>{pod.name} ({pod.code})</option>
                  ))}
                </select>
                {selectedPod && (
                  <p className="text-[11px] text-emerald-400 mt-1.5 font-medium">
                    Assigned Pod Code: {selectedPod.code}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-2 mb-3 pb-1 border-b border-white/5">
                <Layers className="w-4 h-4 text-[#C3073F]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">Section C – Organizational Assignment</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Assigned Operational Pod *</label>
                  <select
                    name="podId"
                    value={formData.podId}
                    onChange={handleChange}
                    required
                    className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  >
                    {pods.map(pod => (
                      <option key={pod.id} value={pod.id}>{pod.name} ({pod.code})</option>
                    ))}
                  </select>
                  {selectedPod && (
                    <p className="text-[11px] text-emerald-400 mt-1 font-medium">
                      Supervisor: {selectedPod.lead_name || 'Designated Pod Lead'}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Primary D2C Brand *</label>
                  <select
                    name="primaryBrandId"
                    value={formData.primaryBrandId}
                    onChange={handleChange}
                    required
                    className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  >
                    {brands.map(b => (
                      <option key={b.id} value={b.id}>{b.name} ({b.code}) - {b.allocation_type}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Primary Operational Process *</label>
                  <select
                    name="primaryProcessId"
                    value={formData.primaryProcessId}
                    onChange={handleChange}
                    required
                    className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                  >
                    {processes.length > 0 ? (
                      processes.map(p => (
                        <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                      ))
                    ) : (
                      <>
                        <option value="21">Customer Support (CS)</option>
                        <option value="22">Abandoned Cart Conversion (ACC)</option>
                        <option value="23">Customer Retention (RETENTION)</option>
                        <option value="24">Non-Delivery Reports (NDR)</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {/* Secondary Assignment Toggle */}
              <div className="mt-4 pt-3 border-t border-white/5">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#D1D5DB]">
                  <input
                    type="checkbox"
                    name="hasSecondary"
                    checked={formData.hasSecondary}
                    onChange={handleChange}
                    className="w-4 h-4 accent-[#C3073F] rounded"
                  />
                  <span>Configure Secondary Shared Brand Assignment (Optional)</span>
                </label>

                {formData.hasSecondary && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3 p-3 bg-[#1A1A1D] rounded-xl border border-white/10">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#9CA3AF] mb-1">Secondary Brand</label>
                      <select
                        name="secondaryBrandId"
                        value={formData.secondaryBrandId}
                        onChange={handleChange}
                        className="w-full bg-[#202024] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                      >
                        <option value="">Select Secondary Brand...</option>
                        {brands.map(b => (
                          <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#9CA3AF] mb-1">Secondary Process</label>
                      <select
                        name="secondaryProcessId"
                        value={formData.secondaryProcessId}
                        onChange={handleChange}
                        className="w-full bg-[#202024] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                      >
                        <option value="">Select Secondary Process...</option>
                        {processes.length > 0 ? (
                          processes.map(p => (
                            <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                          ))
                        ) : (
                          <>
                            <option value="21">Customer Support (CS)</option>
                            <option value="22">Abandoned Cart Conversion (ACC)</option>
                            <option value="23">Customer Retention (RETENTION)</option>
                            <option value="24">Non-Delivery Reports (NDR)</option>
                          </>
                        )}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section D: Account Details & Notes */}
          <div>
            <div className="flex items-center gap-2 mb-3 pb-1 border-b border-white/5">
              <Shield className="w-4 h-4 text-[#C3073F]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Section D – Account & Access Governance</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-[#1A1A1D] border border-white/10 text-xs">
                <span className="text-[11px] text-[#9CA3AF] uppercase font-bold tracking-wider">Access Role</span>
                <div className="font-bold text-white mt-0.5 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#C3073F]" />
                  EMPLOYEE (Operations Specialist)
                </div>
                <p className="text-[11px] text-[#9CA3AF] mt-1">
                  Default temporary password: <code className="text-amber-300 font-mono">Employee123!</code>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">
                  Admin Notes <span className="text-[10px] text-[#9CA3AF] font-normal">(Confidential, visible only to Admin)</span>
                </label>
                <textarea
                  name="adminNotes"
                  rows="2"
                  value={formData.adminNotes}
                  onChange={handleChange}
                  placeholder="e.g. Previous experience in apparel CS, fast typing speed, recommended by Pod Lead..."
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl p-2.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
                />
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-[#D1D5DB] hover:text-white bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#950740] to-[#C3073F] text-white text-xs font-bold uppercase tracking-wider hover:from-[#800536] hover:to-[#a80636] shadow-[0_0_20px_rgba(195,7,63,0.4)] transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Creating Employee...' : '+ Create Employee Account'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}


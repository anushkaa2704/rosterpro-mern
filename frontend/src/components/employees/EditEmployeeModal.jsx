import React, { useState, useEffect } from 'react';
import { employeeManagementApi } from '../../services/api';
import { X, Edit3, Shield, Building2, Layers, Briefcase, Calendar, MapPin, Phone, Mail, User, AlertCircle } from 'lucide-react';

export default function EditEmployeeModal({ isOpen, onClose, employee, onEmployeeUpdated, pods = [], brands = [] }) {
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    designation: '',
    department: '',
    employmentType: 'FULL_TIME',
    status: 'ACTIVE',
    joiningDate: '',
    workLocation: '',
    adminNotes: '',
    podId: '',
    primaryBrandId: '',
    primaryProcessId: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (employee) {
      setFormData({
        name: employee.name || '',
        phone: employee.phone || '',
        designation: employee.designation || 'Customer Support Specialist',
        department: employee.department || 'Operations',
        employmentType: employee.employment_type || 'FULL_TIME',
        status: employee.status || 'ACTIVE',
        joiningDate: employee.joining_date || '',
        workLocation: employee.work_location || 'Headquarters (Mumbai)',
        adminNotes: employee.admin_notes || '',
        podId: employee.pod_id ? String(employee.pod_id) : (pods[0]?.id ? String(pods[0].id) : ''),
        primaryBrandId: employee.primary_brand_id ? String(employee.primary_brand_id) : (brands[0]?.id ? String(brands[0].id) : ''),
        primaryProcessId: employee.primary_process_id ? String(employee.primary_process_id) : '9'
      });
    }
  }, [employee, pods, brands]);

  if (!isOpen || !employee) return null;

  const selectedPod = pods.find(p => p.id === parseInt(formData.podId, 10));

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.name.trim()) {
      setError('Employee name cannot be empty.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        designation: formData.designation.trim(),
        department: formData.department.trim(),
        employmentType: formData.employmentType,
        status: formData.status,
        joiningDate: formData.joiningDate,
        workLocation: formData.workLocation.trim(),
        adminNotes: formData.adminNotes.trim(),
        podId: formData.podId ? parseInt(formData.podId, 10) : undefined,
        primaryBrandId: formData.primaryBrandId ? parseInt(formData.primaryBrandId, 10) : undefined,
        primaryProcessId: formData.primaryProcessId ? parseInt(formData.primaryProcessId, 10) : undefined
      };

      const res = await employeeManagementApi.updateEmployee(employee.id, payload);
      if (res.data.success) {
        onEmployeeUpdated(res.data.message);
        onClose();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update employee information.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-2xl my-8 bg-[#202024] border border-white/10 rounded-2xl shadow-2xl overflow-hidden font-sans">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 bg-[#1A1A1D]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#8F2232]/30 border border-[#8F2232]/50 flex items-center justify-center text-[#FF85A1]">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">Edit Employee Profile</h2>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/10 text-white/80 font-bold">
                  {employee.employee_id || `ID #${employee.id}`}
                </span>
              </div>
              <p className="text-xs text-[#9CA3AF] mt-0.5">Modify personal, employment, and pod assignment details</p>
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
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/50 flex items-center gap-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Personal Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Full Name</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Phone Number</label>
              <input
                type="text"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
              />
            </div>
          </div>

          {/* Designation & Department */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Designation</label>
              <input
                type="text"
                name="designation"
                value={formData.designation}
                onChange={handleChange}
                required
                className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Department</label>
              <input
                type="text"
                name="department"
                value={formData.department}
                onChange={handleChange}
                required
                className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
              />
            </div>
          </div>

          {/* Status & Employment Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Employment Status</label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
              >
                <option value="ACTIVE">ACTIVE (Fully Scheduled)</option>
                <option value="INACTIVE">INACTIVE (Deactivated / Sabbatical)</option>
                <option value="ON_LEAVE">ON_LEAVE (Excused Absence)</option>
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
                <option value="PART_TIME">Part-time Associate</option>
                <option value="CONTRACT">Contract Specialist</option>
              </select>
            </div>
          </div>

          {/* Pod Re-assignment */}
          <div className="p-4 rounded-xl bg-[#1A1A1D] border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-white uppercase tracking-wider">
                Pod Reassignment & Governance
              </label>
              <span className="text-[10px] text-[#9CA3AF]">Preserves historical rosters</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <select
                  name="podId"
                  value={formData.podId}
                  onChange={handleChange}
                  className="w-full bg-[#202024] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
                >
                  {pods.map(pod => (
                    <option key={pod.id} value={pod.id}>{pod.name} ({pod.code})</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center text-xs text-emerald-400 font-semibold px-2">
                Lead: {selectedPod?.lead_name || 'Designated Lead'}
              </div>
            </div>
          </div>

          {/* Location & Joining Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            <div>
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">Joining Date</label>
              <input
                type="date"
                name="joiningDate"
                value={formData.joiningDate}
                onChange={handleChange}
                className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
              />
            </div>
          </div>

          {/* Admin Notes */}
          <div>
            <label className="block text-xs font-semibold text-[#D1D5DB] mb-1">
              Admin Notes <span className="text-[10px] text-[#9CA3AF] font-normal">(Confidential, visible only to Admin)</span>
            </label>
            <textarea
              name="adminNotes"
              rows="2"
              value={formData.adminNotes}
              onChange={handleChange}
              placeholder="Operational performance feedback, audit remarks, shift flexibility notes..."
              className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl p-2.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
            />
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
              {loading ? 'Saving...' : 'Save Employee Details'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}


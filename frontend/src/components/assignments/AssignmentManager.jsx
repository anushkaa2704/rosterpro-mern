import React, { useState, useEffect } from 'react';
import { assignmentApi, brandApi, employeeManagementApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { 
  Users, 
  Building2, 
  Layers, 
  Search, 
  Filter, 
  Plus, 
  Check, 
  X, 
  Edit2, 
  Trash2, 
  Power, 
  Calendar, 
  AlertCircle, 
  ChevronLeft, 
  ChevronRight,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  Star
} from 'lucide-react';

export default function AssignmentManager() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isPodLead = user?.role === 'POD_LEAD';

  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

  // Filter states
  const [search, setSearch] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedType, setSelectedType] = useState('ALL');

  // Metadata for dropdowns
  const [brands, setBrands] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [brandProcessesMap, setBrandProcessesMap] = useState({});

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    userId: '',
    brandId: '',
    processId: '',
    assignmentType: 'DEDICATED',
    isPrimary: true,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: ''
  });
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState(null);

  // Edit Modal
  const [editingAssignment, setEditingAssignment] = useState(null);
  const [editForm, setEditForm] = useState({
    assignmentType: 'DEDICATED',
    isPrimary: true,
    startDate: '',
    endDate: '',
    status: 'ACTIVE'
  });
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState(null);

  // Toast
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchAssignments = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.page,
        limit: pagination.limit,
        search: search.trim() || undefined,
        brandId: selectedBrand !== 'ALL' ? selectedBrand : undefined,
        status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
        assignmentType: selectedType !== 'ALL' ? selectedType : undefined
      };

      const res = await assignmentApi.getAssignments(params);
      if (res.data.success) {
        setAssignments(res.data.assignments);
        setPagination(res.data.pagination);
      }
    } catch (err) {
      console.error('[AssignmentManager] Fetch error:', err);
      showToast('Failed to load assignments.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadMetadata = async () => {
    try {
      const [bRes, eRes] = await Promise.all([
        brandApi.getBrands({ limit: 100 }),
        employeeManagementApi.getEmployees({ limit: 200, status: 'ACTIVE' })
      ]);
      if (bRes.data.success) setBrands(bRes.data.brands);
      if (eRes.data.success) setEmployees(eRes.data.employees);
    } catch (err) {
      console.error('[AssignmentManager] Metadata error:', err);
    }
  };

  useEffect(() => {
    loadMetadata();
  }, []);

  useEffect(() => {
    fetchAssignments();
  }, [pagination.page, selectedBrand, selectedStatus, selectedType]);

  // When brand changes in Add Form, fetch its processes
  const handleAddBrandChange = async (bId) => {
    setAddForm(prev => ({ ...prev, brandId: bId, processId: '' }));
    if (!bId) return;

    if (!brandProcessesMap[bId]) {
      try {
        const res = await brandApi.getBrandProcesses(bId);
        if (res.data.success) {
          setBrandProcessesMap(prev => ({ ...prev, [bId]: res.data.processes }));
        }
      } catch (err) {
        console.error('[AssignmentManager] Processes fetch error:', err);
      }
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setAddError(null);

    if (!addForm.userId || !addForm.brandId || !addForm.processId) {
      setAddError('Please select employee, brand, and operational process.');
      return;
    }

    if (addForm.startDate && addForm.endDate && new Date(addForm.startDate) > new Date(addForm.endDate)) {
      setAddError('Start date cannot be after end date.');
      return;
    }

    setAddLoading(true);
    try {
      const res = await assignmentApi.createAssignment({
        userId: parseInt(addForm.userId, 10),
        brandId: parseInt(addForm.brandId, 10),
        processId: parseInt(addForm.processId, 10),
        assignmentType: addForm.assignmentType,
        isPrimary: addForm.isPrimary,
        startDate: addForm.startDate || null,
        endDate: addForm.endDate || null
      });

      if (res.data.success) {
        showToast(res.data.message, 'success');
        setIsAddModalOpen(false);
        fetchAssignments();
      }
    } catch (err) {
      setAddError(err.response?.data?.message || 'Failed to create assignment.');
    } finally {
      setAddLoading(false);
    }
  };

  const openEditModal = (a) => {
    setEditingAssignment(a);
    setEditForm({
      assignmentType: a.assignment_type || 'DEDICATED',
      isPrimary: Boolean(a.is_primary),
      startDate: a.start_date || '',
      endDate: a.end_date || '',
      status: a.status || 'ACTIVE'
    });
    setEditError(null);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditError(null);

    if (editForm.startDate && editForm.endDate && new Date(editForm.startDate) > new Date(editForm.endDate)) {
      setEditError('Start date cannot be after end date.');
      return;
    }

    setEditLoading(true);
    try {
      const res = await assignmentApi.updateAssignment(editingAssignment.id, editForm);
      if (res.data.success) {
        showToast('Assignment details updated.', 'success');
        setEditingAssignment(null);
        fetchAssignments();
      }
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update assignment.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleToggleStatus = async (a) => {
    const targetStatus = a.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await assignmentApi.updateAssignmentStatus(a.id, targetStatus);
      if (res.data.success) {
        showToast(`Assignment status updated to ${targetStatus}.`, 'success');
        setAssignments(prev => prev.map(item => item.id === a.id ? { ...item, status: targetStatus } : item));
      }
    } catch (err) {
      showToast('Failed to update assignment status.', 'error');
    }
  };

  const handleDeleteAssignment = async (id) => {
    if (!window.confirm('Are you sure you want to remove this assignment record?')) return;
    try {
      const res = await assignmentApi.deleteAssignment(id);
      if (res.data.success) {
        showToast('Assignment removed.', 'success');
        fetchAssignments();
      }
    } catch (err) {
      showToast('Failed to remove assignment.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toast && (
        <div className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold ${
          toast.type === 'success' 
            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300' 
            : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
        }`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-white/60 hover:text-white">✕</button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#222226] border border-white/10">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') fetchAssignments(); }}
              placeholder="Search by staff name, ID or brand..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#1A1A1D] border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-[#C3073F]"
            />
          </div>

          {/* Brand Filter */}
          <div className="flex items-center gap-1.5 bg-[#1A1A1D] px-2.5 py-1.5 rounded-xl border border-white/10 text-xs">
            <Building2 className="w-3.5 h-3.5 text-[#9CA3AF]" />
            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Brands</option>
              {brands.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          {/* Model Filter */}
          <div className="flex items-center gap-1.5 bg-[#1A1A1D] px-2.5 py-1.5 rounded-xl border border-white/10 text-xs">
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Models</option>
              <option value="DEDICATED">Dedicated (~80%)</option>
              <option value="SHARED">Shared Resource</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 bg-[#1A1A1D] px-2.5 py-1.5 rounded-xl border border-white/10 text-xs">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchAssignments()}
            disabled={loading}
            className="p-2 rounded-xl bg-[#1A1A1D] border border-white/10 text-[#9CA3AF] hover:text-white transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {(isAdmin || isPodLead) && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#C3073F] hover:bg-[#950740] text-white text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-[#C3073F]/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Assign Staff</span>
            </button>
          )}
        </div>
      </div>

      {/* Assignments Table */}
      <div className="rounded-2xl bg-[#222226] border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1A1A1D] text-[#9CA3AF] uppercase text-[10px] tracking-wider border-b border-white/10">
              <tr>
                <th className="px-4 py-3.5 font-bold">Employee</th>
                <th className="px-3 py-3.5 font-bold">Pod</th>
                <th className="px-3 py-3.5 font-bold">Assigned Brand</th>
                <th className="px-3 py-3.5 font-bold">Operational Process</th>
                <th className="px-3 py-3.5 font-bold">Model</th>
                <th className="px-3 py-3.5 font-bold">Primary?</th>
                <th className="px-3 py-3.5 font-bold">Duration</th>
                <th className="px-3 py-3.5 font-bold">Status</th>
                {(isAdmin || isPodLead) && <th className="px-4 py-3.5 text-right font-bold">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-[#9CA3AF]">
                    <div className="w-7 h-7 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <span>Loading workforce assignments...</span>
                  </td>
                </tr>
              ) : assignments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-[#9CA3AF]">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-40 text-[#9CA3AF]" />
                    <p className="font-semibold text-white">No assignments found</p>
                    <p className="text-[11px] mt-1">Assign employees to client brand tracks.</p>
                  </td>
                </tr>
              ) : (
                assignments.map(a => (
                  <tr key={a.id} className="hover:bg-white/[0.02] transition-colors">
                    {/* Employee */}
                    <td className="px-4 py-3">
                      <div className="font-bold text-white">{a.employee_name}</div>
                      <div className="text-[10px] font-mono text-[#9CA3AF]">{a.employee_id} • {a.employee_email}</div>
                    </td>

                    {/* Pod */}
                    <td className="px-3 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/5 border border-white/10 text-white">
                        {a.pod_name || 'Pod Unassigned'}
                      </span>
                    </td>

                    {/* Brand */}
                    <td className="px-3 py-3">
                      <div className="font-semibold text-white">{a.brand_name}</div>
                      <span className="text-[10px] font-mono text-[#9CA3AF]">{a.brand_code}</span>
                    </td>

                    {/* Process */}
                    <td className="px-3 py-3">
                      <div className="font-semibold text-white">{a.process_name}</div>
                      <span className="text-[10px] font-mono text-[#FF85A1]">{a.process_code}</span>
                    </td>

                    {/* Model */}
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        a.assignment_type === 'DEDICATED'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                          : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                      }`}>
                        {a.assignment_type}
                      </span>
                    </td>

                    {/* Primary */}
                    <td className="px-3 py-3">
                      {a.is_primary ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          <Star className="w-3 h-3 fill-emerald-300" />
                          <span>PRIMARY</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/5 text-[#9CA3AF]">
                          Secondary
                        </span>
                      )}
                    </td>

                    {/* Duration */}
                    <td className="px-3 py-3 font-mono text-[11px] text-[#9CA3AF]">
                      <div>{a.start_date || 'Active'}</div>
                      {a.end_date && <div className="text-[10px] text-white/40">to {a.end_date}</div>}
                    </td>

                    {/* Status */}
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        a.status === 'ACTIVE'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-zinc-500/20 text-zinc-400 border border-zinc-500/30'
                      }`}>
                        {a.status}
                      </span>
                    </td>

                    {/* Actions */}
                    {(isAdmin || isPodLead) && (
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(a)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 transition-colors"
                            title="Edit Assignment Dates/Type"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleToggleStatus(a)}
                            className={`p-1.5 rounded-lg transition-colors ${
                              a.status === 'ACTIVE'
                                ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400'
                                : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400'
                            }`}
                            title={a.status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>

                          {!a.is_primary && (
                            <button
                              onClick={() => handleDeleteAssignment(a.id)}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-white/40 hover:text-rose-400 transition-colors"
                              title="Delete Secondary Assignment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-[#1A1A1D] text-xs">
          <div className="text-[#9CA3AF]">
            Showing <span className="font-bold text-white">{assignments.length}</span> of{' '}
            <span className="font-bold text-white">{pagination.total}</span> workforce assignments
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPagination(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
              disabled={pagination.page <= 1 || loading}
              className="p-1.5 rounded-lg border border-white/10 text-[#9CA3AF] hover:text-white disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 rounded-lg bg-white/5 font-mono text-white text-xs">
              Page {pagination.page} of {pagination.totalPages || 1}
            </span>
            <button
              onClick={() => setPagination(prev => ({ ...prev, page: Math.min(pagination.totalPages, prev.page + 1) }))}
              disabled={pagination.page >= pagination.totalPages || loading}
              className="p-1.5 rounded-lg border border-white/10 text-[#9CA3AF] hover:text-white disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL: ADD ASSIGNMENT */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#C3073F]" />
                <h3 className="text-base font-bold text-white">Create Workforce Assignment</h3>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              {addError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{addError}</span>
                </div>
              )}

              {/* Step 1: Employee */}
              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                  Select Employee <span className="text-[#C3073F]">*</span>
                </label>
                <select
                  value={addForm.userId}
                  onChange={(e) => setAddForm(prev => ({ ...prev, userId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                  required
                >
                  <option value="">-- Choose Employee --</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.employee_id}) - {emp.pod_name || 'No Pod'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Brand */}
              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                  Select Active Brand <span className="text-[#C3073F]">*</span>
                </label>
                <select
                  value={addForm.brandId}
                  onChange={(e) => handleAddBrandChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                  required
                >
                  <option value="">-- Choose Brand --</option>
                  {brands.filter(b => b.status === 'ACTIVE').map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 3: Cascading Process */}
              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                  Select Brand Process <span className="text-[#C3073F]">*</span>
                </label>
                <select
                  value={addForm.processId}
                  onChange={(e) => setAddForm(prev => ({ ...prev, processId: e.target.value }))}
                  disabled={!addForm.brandId}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F] disabled:opacity-40"
                  required
                >
                  <option value="">-- Choose Process under Brand --</option>
                  {(brandProcessesMap[addForm.brandId] || []).filter(p => p.status === 'ACTIVE').map(p => (
                    <option key={p.process_id} value={p.process_id}>
                      {p.process_name} ({p.process_code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 4: Model & Primary */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Assignment Model</label>
                  <select
                    value={addForm.assignmentType}
                    onChange={(e) => setAddForm(prev => ({ ...prev, assignmentType: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                  >
                    <option value="DEDICATED">Dedicated (~80%)</option>
                    <option value="SHARED">Shared Resource</option>
                  </select>
                </div>

                <div className="flex flex-col justify-center pt-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                    <input
                      type="checkbox"
                      checked={addForm.isPrimary}
                      onChange={(e) => setAddForm(prev => ({ ...prev, isPrimary: e.target.checked }))}
                      className="w-4 h-4 accent-[#C3073F] rounded cursor-pointer"
                    />
                    <span>Primary Assignment</span>
                  </label>
                  <span className="text-[10px] text-[#9CA3AF]">Default brand for weekly shift baseline</span>
                </div>
              </div>

              {/* Dates */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Start Date</label>
                  <input
                    type="date"
                    value={addForm.startDate}
                    onChange={(e) => setAddForm(prev => ({ ...prev, startDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">End Date (Optional)</label>
                  <input
                    type="date"
                    value={addForm.endDate}
                    onChange={(e) => setAddForm(prev => ({ ...prev, endDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/10 text-xs text-[#9CA3AF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addLoading}
                  className="px-5 py-2 rounded-xl bg-[#C3073F] text-white text-xs font-bold"
                >
                  {addLoading ? 'Assigning...' : 'Save Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT ASSIGNMENT */}
      {editingAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <h3 className="text-base font-bold text-white">Edit Assignment</h3>
                <p className="text-xs text-[#9CA3AF]">
                  {editingAssignment.employee_name} • {editingAssignment.brand_name} ({editingAssignment.process_code})
                </p>
              </div>
              <button onClick={() => setEditingAssignment(null)} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Assignment Model</label>
                <select
                  value={editForm.assignmentType}
                  onChange={(e) => setEditForm(prev => ({ ...prev, assignmentType: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                >
                  <option value="DEDICATED">Dedicated (~80%)</option>
                  <option value="SHARED">Shared Resource</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-[#9CA3AF]">Set as Primary Brand Assignment</span>
                <input
                  type="checkbox"
                  checked={editForm.isPrimary}
                  onChange={(e) => setEditForm(prev => ({ ...prev, isPrimary: e.target.checked }))}
                  className="w-4 h-4 accent-[#C3073F] rounded cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Start Date</label>
                  <input
                    type="date"
                    value={editForm.startDate}
                    onChange={(e) => setEditForm(prev => ({ ...prev, startDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">End Date</label>
                  <input
                    type="date"
                    value={editForm.endDate}
                    onChange={(e) => setEditForm(prev => ({ ...prev, endDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Assignment Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm(prev => ({ ...prev, status: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingAssignment(null)}
                  className="px-4 py-2 rounded-xl border border-white/10 text-xs text-[#9CA3AF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="px-5 py-2 rounded-xl bg-[#C3073F] text-white text-xs font-bold"
                >
                  {editLoading ? 'Saving...' : 'Update Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


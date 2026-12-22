import React, { useState, useEffect } from 'react';
import { brandApi, processApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { 
  Layers, 
  Building2, 
  Search, 
  Filter, 
  Plus, 
  Calendar, 
  Edit2, 
  Power, 
  Clock, 
  Users, 
  Check, 
  AlertCircle, 
  X,
  RefreshCw,
  Sparkles
} from 'lucide-react';

export default function ProcessManagement({ onSelectProcessForCalendar }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [brands, setBrands] = useState([]);
  const [catalogProcesses, setCatalogProcesses] = useState([]);
  const [selectedBrandId, setSelectedBrandId] = useState('ALL');
  const [brandProcesses, setBrandProcesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Add Process Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addFormData, setAddFormData] = useState({
    brandId: '',
    processMode: 'CATALOG', // 'CATALOG' | 'NEW'
    processId: '',
    name: '',
    code: '',
    description: '',
    min_staffing: 1,
    target_staffing: 2,
    max_staffing: 4,
    continuous_coverage: false,
    operating_hours: '09:00 - 18:00',
    notes: ''
  });
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState(null);

  // Edit Process Modal
  const [editingProcess, setEditingProcess] = useState(null);
  const [editFormData, setEditFormData] = useState({
    min_staffing: 1,
    target_staffing: 2,
    max_staffing: 4,
    continuous_coverage: false,
    operating_hours: '09:00 - 18:00',
    notes: '',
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

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [brandsRes, catalogRes] = await Promise.all([
        brandApi.getBrands({ limit: 100 }),
        processApi.getCatalogProcesses()
      ]);

      if (brandsRes.data.success) {
        setBrands(brandsRes.data.brands);
        if (brandsRes.data.brands.length > 0 && selectedBrandId === 'ALL') {
          // If all brands, fetch all processes across brands
          fetchAllBrandProcesses(brandsRes.data.brands);
        }
      }
      if (catalogRes.data.success) {
        setCatalogProcesses(catalogRes.data.processes);
      }
    } catch (err) {
      console.error('[ProcessManagement] Error:', err);
      showToast('Failed to load process catalog.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchAllBrandProcesses = async (brandList) => {
    try {
      const processPromises = brandList.map(b => brandApi.getBrandProcesses(b.id).catch(() => ({ data: { processes: [] } })));
      const results = await Promise.all(processPromises);
      const combined = results.flatMap(r => r.data?.processes || []);
      setBrandProcesses(combined);
    } catch (err) {
      console.error('[ProcessManagement] Error fetching all processes:', err);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const handleBrandFilterChange = async (brandId) => {
    setSelectedBrandId(brandId);
    setLoading(true);
    try {
      if (brandId === 'ALL') {
        await fetchAllBrandProcesses(brands);
      } else {
        const res = await brandApi.getBrandProcesses(brandId);
        if (res.data.success) {
          setBrandProcesses(res.data.processes);
        }
      }
    } catch (err) {
      console.error('[ProcessManagement] Filter error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setAddError(null);

    const bId = parseInt(addFormData.brandId, 10);
    if (!bId) {
      setAddError('Please select a target brand.');
      return;
    }

    if (addFormData.processMode === 'CATALOG' && !addFormData.processId) {
      setAddError('Please select a process from the catalog.');
      return;
    }

    if (addFormData.processMode === 'NEW' && (!addFormData.name.trim() || !addFormData.code.trim())) {
      setAddError('Process name and unique code are required.');
      return;
    }

    const minStaff = parseInt(addFormData.min_staffing, 10);
    const tgtStaff = parseInt(addFormData.target_staffing, 10);
    const maxStaff = addFormData.max_staffing ? parseInt(addFormData.max_staffing, 10) : null;

    if (tgtStaff < minStaff) {
      setAddError('Target staffing cannot be less than minimum staffing.');
      return;
    }

    if (maxStaff !== null && (maxStaff < tgtStaff || minStaff > maxStaff)) {
      setAddError('Maximum staffing cannot be less than minimum or target staffing.');
      return;
    }

    setAddLoading(true);
    try {
      const payload = {
        processId: addFormData.processMode === 'CATALOG' ? addFormData.processId : undefined,
        name: addFormData.processMode === 'NEW' ? addFormData.name.trim() : undefined,
        code: addFormData.processMode === 'NEW' ? addFormData.code.trim().toUpperCase() : undefined,
        description: addFormData.description,
        min_staffing: minStaff,
        target_staffing: tgtStaff,
        max_staffing: maxStaff,
        continuous_coverage: addFormData.continuous_coverage ? 1 : 0,
        operating_hours: addFormData.operating_hours,
        notes: addFormData.notes
      };

      const res = await brandApi.addProcessToBrand(bId, payload);
      if (res.data.success) {
        showToast(res.data.message, 'success');
        setIsAddModalOpen(false);
        handleBrandFilterChange(selectedBrandId);
      }
    } catch (err) {
      setAddError(err.response?.data?.message || 'Failed to attach process to brand.');
    } finally {
      setAddLoading(false);
    }
  };

  const openEditModal = (proc) => {
    setEditingProcess(proc);
    setEditFormData({
      min_staffing: proc.min_staffing,
      target_staffing: proc.target_staffing,
      max_staffing: proc.max_staffing || '',
      continuous_coverage: Boolean(proc.continuous_coverage),
      operating_hours: proc.operating_hours || '09:00 - 18:00',
      notes: proc.notes || '',
      status: proc.status || 'ACTIVE'
    });
    setEditError(null);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditError(null);

    const minStaff = parseInt(editFormData.min_staffing, 10);
    const tgtStaff = parseInt(editFormData.target_staffing, 10);
    const maxStaff = editFormData.max_staffing ? parseInt(editFormData.max_staffing, 10) : null;

    if (tgtStaff < minStaff) {
      setEditError('Target staffing must be greater than or equal to minimum staffing.');
      return;
    }
    if (maxStaff !== null && (maxStaff < tgtStaff || minStaff > maxStaff)) {
      setEditError('Maximum staffing cannot be less than target or minimum staffing.');
      return;
    }

    setEditLoading(true);
    try {
      const res = await processApi.updateBrandProcess(editingProcess.brand_process_id || editingProcess.id, {
        min_staffing: minStaff,
        target_staffing: tgtStaff,
        max_staffing: maxStaff,
        continuous_coverage: editFormData.continuous_coverage ? 1 : 0,
        operating_hours: editFormData.operating_hours,
        notes: editFormData.notes,
        status: editFormData.status
      });

      if (res.data.success) {
        showToast('Process configuration updated.', 'success');
        setEditingProcess(null);
        handleBrandFilterChange(selectedBrandId);
      }
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update process.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleToggleStatus = async (proc) => {
    const targetStatus = proc.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await processApi.updateBrandProcessStatus(proc.brand_process_id || proc.id, targetStatus);
      if (res.data.success) {
        showToast(`Process status changed to ${targetStatus}.`, 'success');
        setBrandProcesses(prev => prev.map(p => (p.brand_process_id === proc.brand_process_id || p.id === proc.id) ? { ...p, status: targetStatus } : p));
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update status.', 'error');
    }
  };

  const filteredProcesses = brandProcesses.filter(proc => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      proc.process_name?.toLowerCase().includes(term) ||
      proc.process_code?.toLowerCase().includes(term) ||
      proc.brand_name?.toLowerCase().includes(term) ||
      proc.brand_code?.toLowerCase().includes(term)
    );
  });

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

      {/* Header & Filter Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#222226] border border-white/10">
        <div className="flex flex-1 items-center gap-3">
          {/* Brand Scope Dropdown */}
          <div className="flex items-center gap-2 bg-[#1A1A1D] px-3 py-2 rounded-xl border border-white/10 text-xs">
            <Building2 className="w-4 h-4 text-[#C3073F]" />
            <select
              value={selectedBrandId}
              onChange={(e) => handleBrandFilterChange(e.target.value)}
              className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Client Brands ({brands.length})</option>
              {brands.map(b => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search process by name or code..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#1A1A1D] border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-[#C3073F]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleBrandFilterChange(selectedBrandId)}
            disabled={loading}
            className="p-2 rounded-xl bg-[#1A1A1D] border border-white/10 text-[#9CA3AF] hover:text-white transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {isAdmin && (
            <button
              onClick={() => {
                setAddFormData(prev => ({
                  ...prev,
                  brandId: selectedBrandId !== 'ALL' ? selectedBrandId : (brands[0]?.id || '')
                }));
                setIsAddModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#C3073F] hover:bg-[#950740] text-white text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-[#C3073F]/20"
            >
              <Plus className="w-4 h-4" />
              <span>Configure Process</span>
            </button>
          )}
        </div>
      </div>

      {/* Processes Table */}
      <div className="rounded-2xl bg-[#222226] border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1A1A1D] text-[#9CA3AF] uppercase text-[10px] tracking-wider border-b border-white/10">
              <tr>
                <th className="px-4 py-3.5 font-bold">Process Name & Code</th>
                <th className="px-3 py-3.5 font-bold">Associated Brand</th>
                <th className="px-3 py-3.5 font-bold">Operating Days</th>
                <th className="px-3 py-3.5 font-bold">Daily Hours</th>
                <th className="px-3 py-3.5 font-bold">Staffing Rules</th>
                <th className="px-3 py-3.5 font-bold text-center">Assigned Staff</th>
                <th className="px-3 py-3.5 font-bold">Status</th>
                <th className="px-4 py-3.5 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-[#9CA3AF]">
                    <div className="w-7 h-7 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <span>Loading operational processes...</span>
                  </td>
                </tr>
              ) : filteredProcesses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-[#9CA3AF]">
                    <Layers className="w-8 h-8 mx-auto mb-2 opacity-40 text-[#9CA3AF]" />
                    <p className="font-semibold text-white">No processes found</p>
                    <p className="text-[11px] mt-1">Configure an operational process under a brand to get started.</p>
                  </td>
                </tr>
              ) : (
                filteredProcesses.map(proc => (
                  <tr key={proc.brand_process_id || proc.id} className="hover:bg-white/[0.02] transition-colors">
                    {/* Process Info */}
                    <td className="px-4 py-3">
                      <div className="font-bold text-white flex items-center gap-2">
                        <span>{proc.process_name}</span>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-[#950740]/20 text-[#FF85A1] border border-[#C3073F]/30">
                          {proc.process_code}
                        </span>
                      </div>
                      {proc.notes && (
                        <div className="text-[10px] text-[#9CA3AF] mt-0.5 truncate max-w-xs">{proc.notes}</div>
                      )}
                    </td>

                    {/* Associated Brand */}
                    <td className="px-3 py-3">
                      <div className="font-semibold text-white">{proc.brand_name}</div>
                      <div className="text-[10px] font-mono text-[#9CA3AF]">{proc.brand_code}</div>
                    </td>

                    {/* Operating Days */}
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        proc.open_days_count === 7
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}>
                        {proc.open_days_count === 7 ? '7 Days (365 Open)' : `${proc.open_days_count || 6} Days/Wk`}
                      </span>
                    </td>

                    {/* Hours */}
                    <td className="px-3 py-3 font-mono text-[11px] text-[#9CA3AF]">
                      {proc.operating_hours || '09:00 - 18:00'}
                    </td>

                    {/* Staffing Requirements */}
                    <td className="px-3 py-3 text-[11px]">
                      <div>
                        <span className="font-bold text-white">Min: {proc.min_staffing}</span>
                        <span className="text-[#9CA3AF] mx-1">|</span>
                        <span className="text-[#9CA3AF]">Tgt: {proc.target_staffing}</span>
                        {proc.max_staffing && (
                          <>
                            <span className="text-[#9CA3AF] mx-1">|</span>
                            <span className="text-[#9CA3AF]">Max: {proc.max_staffing}</span>
                          </>
                        )}
                      </div>
                      {proc.continuous_coverage ? (
                        <span className="text-[9px] font-bold text-[#FF85A1] mt-0.5 block">
                          ★ 24x7 Continuous
                        </span>
                      ) : null}
                    </td>

                    {/* Assigned Employees */}
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-white/10 text-white">
                        <Users className="w-3 h-3 text-[#9CA3AF]" />
                        <span>{proc.assigned_employee_count || 0}</span>
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        proc.status === 'ACTIVE'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-zinc-500/20 text-zinc-400 border border-zinc-500/30'
                      }`}>
                        {proc.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            if (onSelectProcessForCalendar) {
                              onSelectProcessForCalendar(proc.brand_process_id || proc.id);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#C3073F]/20 hover:bg-[#C3073F]/30 text-[#FF85A1] border border-[#C3073F]/40 text-[11px] font-semibold transition-colors flex items-center gap-1"
                          title="Configure Operating Calendar & Staffing"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Calendar</span>
                        </button>

                        {isAdmin && (
                          <>
                            <button
                              onClick={() => openEditModal(proc)}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white transition-colors"
                              title="Edit Staffing Rules"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => handleToggleStatus(proc)}
                              className={`p-1.5 rounded-lg transition-colors ${
                                proc.status === 'ACTIVE'
                                  ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400'
                                  : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400'
                              }`}
                              title={proc.status === 'ACTIVE' ? 'Deactivate Track' : 'Activate Track'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: ADD PROCESS TO BRAND */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#222226]">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-[#950740]/20 text-[#C3073F] border border-[#C3073F]/30">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Attach Process to Brand</h3>
                  <p className="text-xs text-[#9CA3AF]">Establish operational SLA track with staffing parameters</p>
                </div>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-6 space-y-4">
              {addError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{addError}</span>
                </div>
              )}

              {/* Target Brand */}
              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                  Select Target Brand <span className="text-[#C3073F]">*</span>
                </label>
                <select
                  value={addFormData.brandId}
                  onChange={(e) => setAddFormData(prev => ({ ...prev, brandId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                  required
                >
                  <option value="">-- Choose Brand --</option>
                  {brands.filter(b => b.status === 'ACTIVE').map(b => (
                    <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                  ))}
                </select>
              </div>

              {/* Mode Toggle: Existing Catalog vs Custom Process */}
              <div className="flex items-center gap-3 border-b border-white/10 pb-3">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                  <input
                    type="radio"
                    name="procMode"
                    checked={addFormData.processMode === 'CATALOG'}
                    onChange={() => setAddFormData(prev => ({ ...prev, processMode: 'CATALOG' }))}
                    className="accent-[#C3073F]"
                  />
                  <span>Select from Master Catalog</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-white">
                  <input
                    type="radio"
                    name="procMode"
                    checked={addFormData.processMode === 'NEW'}
                    onChange={() => setAddFormData(prev => ({ ...prev, processMode: 'NEW' }))}
                    className="accent-[#C3073F]"
                  />
                  <span>Create Custom Process</span>
                </label>
              </div>

              {addFormData.processMode === 'CATALOG' ? (
                <div>
                  <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                    Catalog Process <span className="text-[#C3073F]">*</span>
                  </label>
                  <select
                    value={addFormData.processId}
                    onChange={(e) => setAddFormData(prev => ({ ...prev, processId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                    required
                  >
                    <option value="">-- Select Process --</option>
                    {catalogProcesses.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.code}) - {p.description || 'Standard Process'}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                      Process Name <span className="text-[#C3073F]">*</span>
                    </label>
                    <input
                      type="text"
                      value={addFormData.name}
                      onChange={(e) => setAddFormData(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="e.g. VIP Concierge Desk"
                      className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                      Process Code <span className="text-[#C3073F]">*</span>
                    </label>
                    <input
                      type="text"
                      value={addFormData.code}
                      onChange={(e) => setAddFormData(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                      placeholder="e.g. VIP_CS"
                      className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white font-mono uppercase text-xs focus:outline-none focus:border-[#C3073F]"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Staffing Requirements */}
              <div className="p-3.5 rounded-xl bg-[#222226] border border-white/10 space-y-3">
                <div className="text-[11px] font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#C3073F]" />
                  <span>Staffing Rules (Min ≤ Target ≤ Max)</span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#9CA3AF] mb-1">Min Staffing</label>
                    <input
                      type="number"
                      min="0"
                      value={addFormData.min_staffing}
                      onChange={(e) => setAddFormData(prev => ({ ...prev, min_staffing: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#1A1A1D] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-[#9CA3AF] mb-1">Target Staffing</label>
                    <input
                      type="number"
                      min="1"
                      value={addFormData.target_staffing}
                      onChange={(e) => setAddFormData(prev => ({ ...prev, target_staffing: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#1A1A1D] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-[#9CA3AF] mb-1">Max Staffing</label>
                    <input
                      type="number"
                      min="1"
                      value={addFormData.max_staffing}
                      onChange={(e) => setAddFormData(prev => ({ ...prev, max_staffing: e.target.value }))}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#1A1A1D] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-[#9CA3AF]">24x7 Continuous Daily Coverage</span>
                  <input
                    type="checkbox"
                    checked={addFormData.continuous_coverage}
                    onChange={(e) => setAddFormData(prev => ({ ...prev, continuous_coverage: e.target.checked }))}
                    className="w-4 h-4 accent-[#C3073F] rounded cursor-pointer"
                  />
                </div>
              </div>

              {/* Operating Hours & Notes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">Operating Hours</label>
                  <input
                    type="text"
                    value={addFormData.operating_hours}
                    onChange={(e) => setAddFormData(prev => ({ ...prev, operating_hours: e.target.value }))}
                    placeholder="09:00 - 18:00"
                    className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">Process Notes</label>
                  <input
                    type="text"
                    value={addFormData.notes}
                    onChange={(e) => setAddFormData(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Special instructions"
                    className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
                  />
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/10 text-xs font-semibold text-[#9CA3AF] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addLoading}
                  className="px-5 py-2 rounded-xl bg-[#C3073F] hover:bg-[#950740] text-white text-xs font-bold transition-all flex items-center gap-2"
                >
                  {addLoading ? <span>Configuring...</span> : <span>Save Process</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT PROCESS CONFIGURATION */}
      {editingProcess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <h3 className="text-base font-bold text-white">Edit Process Rules</h3>
                <p className="text-xs text-[#9CA3AF]">
                  {editingProcess.brand_name} • {editingProcess.process_name} ({editingProcess.process_code})
                </p>
              </div>
              <button onClick={() => setEditingProcess(null)} className="text-white/50 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300">
                  {editError}
                </div>
              )}

              {/* Staffing rules */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-[#9CA3AF] mb-1">Min Staffing</label>
                  <input
                    type="number"
                    min="0"
                    value={editFormData.min_staffing}
                    onChange={(e) => setEditFormData(prev => ({ ...prev, min_staffing: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#9CA3AF] mb-1">Target Staffing</label>
                  <input
                    type="number"
                    min="1"
                    value={editFormData.target_staffing}
                    onChange={(e) => setEditFormData(prev => ({ ...prev, target_staffing: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#9CA3AF] mb-1">Max Staffing</label>
                  <input
                    type="number"
                    min="1"
                    value={editFormData.max_staffing}
                    onChange={(e) => setEditFormData(prev => ({ ...prev, max_staffing: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#222226] border border-white/10 text-white text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-[#9CA3AF]">Continuous 24x7 Coverage</span>
                <input
                  type="checkbox"
                  checked={editFormData.continuous_coverage}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, continuous_coverage: e.target.checked }))}
                  className="w-4 h-4 accent-[#C3073F] rounded cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Operating Hours</label>
                <input
                  type="text"
                  value={editFormData.operating_hours}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, operating_hours: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Process Status</label>
                <select
                  value={editFormData.status}
                  onChange={(e) => setEditFormData(prev => ({ ...prev, status: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingProcess(null)}
                  className="px-4 py-2 rounded-xl border border-white/10 text-xs text-[#9CA3AF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="px-5 py-2 rounded-xl bg-[#C3073F] text-white text-xs font-bold"
                >
                  {editLoading ? 'Saving...' : 'Update Process'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


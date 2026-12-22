import React, { useState, useEffect } from 'react';
import { brandApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import AddBrandModal from './AddBrandModal';
import EditBrandModal from './EditBrandModal';
import BrandDetailsModal from './BrandDetailsModal';
import { 
  Building2, 
  Search, 
  Filter, 
  Plus, 
  Eye, 
  Edit2, 
  Power, 
  ChevronLeft, 
  ChevronRight, 
  ArrowUpDown,
  RefreshCw,
  Layers,
  Users,
  AlertTriangle,
  CheckCircle,
  Clock,
  Trash2
} from 'lucide-react';

export default function BrandDirectory({ allBrands = [], onSelectBrandForCalendar, onBrandCreated, onBrandUpdated }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [brands, setBrands] = useState(allBrands && allBrands.length > 0 ? allBrands : []);
  const [loading, setLoading] = useState(!allBrands || allBrands.length === 0);
  const [pagination, setPagination] = useState({ 
    page: 1, 
    limit: 10, 
    total: allBrands?.length || 0, 
    totalPages: Math.ceil((allBrands?.length || 0) / 10) || 1 
  });

  // Filter & Search states
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('ASC');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedForEdit, setSelectedForEdit] = useState(null);
  const [selectedForView, setSelectedForView] = useState(null);
  const [statusConfirmBrand, setStatusConfirmBrand] = useState(null);
  const [statusActionLoading, setStatusActionLoading] = useState(false);
  const [deleteConfirmBrand, setDeleteConfirmBrand] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Toast
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Sync with allBrands from parent if passed
  useEffect(() => {
    if (allBrands && allBrands.length > 0 && (!brands || brands.length === 0)) {
      setBrands(allBrands);
      setPagination(prev => ({
        ...prev,
        total: allBrands.length,
        totalPages: Math.ceil(allBrands.length / prev.limit) || 1
      }));
      setLoading(false);
    }
  }, [allBrands]);

  const fetchBrands = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.page,
        limit: pagination.limit,
        search: search.trim() || undefined,
        status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
        sortBy,
        sortOrder
      };

      const res = await brandApi.getBrands(params);
      if (res.data.success && Array.isArray(res.data.brands)) {
        if (res.data.brands.length === 0 && !search && selectedStatus === 'ALL' && allBrands && allBrands.length > 0) {
          setBrands(allBrands);
          setPagination(prev => ({
            ...prev,
            total: allBrands.length,
            totalPages: Math.ceil(allBrands.length / prev.limit) || 1
          }));
        } else {
          setBrands(res.data.brands);
          setPagination(res.data.pagination || { page: 1, limit: 10, total: res.data.brands.length, totalPages: 1 });
        }
      } else if (allBrands && allBrands.length > 0) {
        setBrands(allBrands);
      }
    } catch (err) {
      console.error('[BrandDirectory] Fetch error:', err);
      if (allBrands && allBrands.length > 0) {
        setBrands(allBrands);
      } else {
        showToast(err.response?.data?.message || 'Failed to load brands.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBrands();
  }, [pagination.page, selectedStatus, sortBy, sortOrder]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPagination(prev => ({ ...prev, page: 1 }));
    fetchBrands();
  };

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder(prev => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortBy(column);
      setSortOrder('ASC');
    }
  };

  const handleToggleStatusConfirm = async () => {
    if (!statusConfirmBrand) return;
    setStatusActionLoading(true);

    const targetStatus = statusConfirmBrand.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await brandApi.updateBrandStatus(statusConfirmBrand.id, targetStatus);
      if (res.data.success) {
        showToast(res.data.message, 'success');
        setBrands(prev => prev.map(b => b.id === statusConfirmBrand.id ? { ...b, status: targetStatus } : b));
        setStatusConfirmBrand(null);
        if (onBrandUpdated) onBrandUpdated();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update brand status.', 'error');
    } finally {
      setStatusActionLoading(false);
    }
  };

  const handleDeleteBrand = async () => {
    if (!deleteConfirmBrand) return;
    setDeleteLoading(true);
    try {
      const res = await brandApi.deleteBrand(deleteConfirmBrand.id);
      if (res.data.success) {
        showToast(res.data.message || 'Brand deleted successfully.', 'success');
        setDeleteConfirmBrand(null);
        fetchBrands();
        if (onBrandUpdated) onBrandUpdated();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete brand.', 'error');
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold animate-in slide-in-from-top-2 duration-200 ${
          toast.type === 'success' 
            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300' 
            : 'bg-rose-950/40 border-rose-500/50 text-rose-300'
        }`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-white/60 hover:text-white">✕</button>
        </div>
      )}

      {/* Top Action / Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#222226] border border-white/10">
        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brands by name, code or description..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#1A1A1D] border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-[#C3073F] transition-colors"
          />
        </form>

        {/* Filter controls */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-[#1A1A1D] px-2.5 py-1.5 rounded-xl border border-white/10 text-xs">
            <Filter className="w-3.5 h-3.5 text-[#9CA3AF]" />
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPagination(prev => ({ ...prev, page: 1 }));
              }}
              className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Brands</option>
              <option value="INACTIVE">Inactive Brands</option>
            </select>
          </div>

          <button
            onClick={() => fetchBrands()}
            disabled={loading}
            className="p-2 rounded-xl bg-[#1A1A1D] border border-white/10 text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors"
            title="Refresh List"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {isAdmin && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#C3073F] hover:bg-[#950740] text-white text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-[#C3073F]/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Brand</span>
            </button>
          )}
        </div>
      </div>

      {/* Brands Directory Table */}
      <div className="rounded-2xl bg-[#222226] border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1A1A1D] text-[#9CA3AF] uppercase text-[10px] tracking-wider border-b border-white/10">
              <tr>
                <th className="px-4 py-3.5 font-bold cursor-pointer hover:text-white" onClick={() => handleSort('code')}>
                  <div className="flex items-center gap-1">
                    <span>Brand Code</span>
                    <ArrowUpDown className="w-3 h-3 text-[#9CA3AF]" />
                  </div>
                </th>
                <th className="px-4 py-3.5 font-bold cursor-pointer hover:text-white" onClick={() => handleSort('name')}>
                  <div className="flex items-center gap-1">
                    <span>Brand Name & Description</span>
                    <ArrowUpDown className="w-3 h-3 text-[#9CA3AF]" />
                  </div>
                </th>
                <th className="px-3 py-3.5 font-bold text-center">Processes</th>
                <th className="px-3 py-3.5 font-bold text-center">Staff Headcount</th>
                <th className="px-3 py-3.5 font-bold">Contact</th>
                <th className="px-3 py-3.5 font-bold cursor-pointer hover:text-white" onClick={() => handleSort('status')}>
                  <div className="flex items-center gap-1">
                    <span>Status</span>
                    <ArrowUpDown className="w-3 h-3 text-[#9CA3AF]" />
                  </div>
                </th>
                <th className="px-4 py-3.5 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-[#9CA3AF]">
                    <div className="w-7 h-7 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <span>Loading brands directory...</span>
                  </td>
                </tr>
              ) : brands.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-[#9CA3AF]">
                    <Building2 className="w-8 h-8 mx-auto mb-2 opacity-40 text-[#9CA3AF]" />
                    <p className="font-semibold text-white">No brands found</p>
                    <p className="text-[11px] mt-1">Try adjusting your search criteria or register a new brand.</p>
                  </td>
                </tr>
              ) : (
                brands.map(brand => (
                  <tr key={brand.id} className="hover:bg-white/[0.02] transition-colors">
                    {/* Brand Code */}
                    <td className="px-4 py-3 font-mono font-bold text-white whitespace-nowrap">
                      <span className="px-2 py-1 rounded bg-white/5 border border-white/10 text-white/90">
                        {brand.code}
                      </span>
                    </td>

                    {/* Brand Name & Description */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">{brand.name}</span>
                        {brand.operating_calendar && (
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-white/5 text-[#FF85A1] border border-[#950740]/40">
                            {brand.operating_calendar.replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] line-clamp-1 mt-0.5">
                        {brand.description || 'Enterprise D2C Brand'}
                      </div>
                    </td>

                    {/* Number of Processes */}
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#950740]/20 text-[#FF85A1] border border-[#C3073F]/30">
                        <Layers className="w-3 h-3" />
                        <span>{brand.process_count || 0}</span>
                      </span>
                    </td>

                    {/* Number of Assigned Employees */}
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/10 text-white/90 border border-white/10">
                        <Users className="w-3 h-3 text-[#9CA3AF]" />
                        <span>{brand.assigned_employee_count ?? brand.assigned_staff_count ?? 0}</span>
                      </span>
                    </td>

                    {/* Contact */}
                    <td className="px-3 py-3 text-[11px] text-[#9CA3AF]">
                      {brand.contact_email ? (
                        <div className="text-white truncate max-w-[140px]">{brand.contact_email}</div>
                      ) : (
                        <span className="text-white/30 italic">No email</span>
                      )}
                      {brand.contact_phone && (
                        <div className="text-[10px] text-[#9CA3AF]">{brand.contact_phone}</div>
                      )}
                    </td>

                    {/* Brand Status */}
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        brand.status === 'ACTIVE'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-zinc-500/20 text-zinc-400 border border-zinc-500/30'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${brand.status === 'ACTIVE' ? 'bg-emerald-400' : 'bg-zinc-400'}`} />
                        <span>{brand.status}</span>
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedForView(brand.id)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white transition-colors"
                          title="View Brand Details & Processes"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {isAdmin && (
                          <>
                            <button
                              onClick={() => setSelectedForEdit(brand)}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white transition-colors"
                              title="Edit Brand Settings"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => setStatusConfirmBrand(brand)}
                              className={`p-1.5 rounded-lg transition-colors ${
                                brand.status === 'ACTIVE'
                                  ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400'
                                  : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400'
                              }`}
                              title={brand.status === 'ACTIVE' ? 'Deactivate Brand' : 'Reactivate Brand'}
                            >
                              <Power className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => setDeleteConfirmBrand(brand)}
                              className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 transition-colors"
                              title="Permanently Delete Brand"
                            >
                              <Trash2 className="w-4 h-4" />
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

        {/* Pagination Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-[#1A1A1D] text-xs">
          <div className="text-[#9CA3AF]">
            Showing <span className="font-bold text-white">{brands.length}</span> of{' '}
            <span className="font-bold text-white">{pagination.total}</span> brands
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPagination(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
              disabled={pagination.page <= 1 || loading}
              className="p-1.5 rounded-lg border border-white/10 text-[#9CA3AF] hover:text-white hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 rounded-lg bg-white/5 font-mono text-white text-xs">
              Page {pagination.page} of {pagination.totalPages || 1}
            </span>
            <button
              onClick={() => setPagination(prev => ({ ...prev, page: Math.min(pagination.totalPages, prev.page + 1) }))}
              disabled={pagination.page >= pagination.totalPages || loading}
              className="p-1.5 rounded-lg border border-white/10 text-[#9CA3AF] hover:text-white hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal: Add Brand */}
      <AddBrandModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onBrandAdded={(newBrand) => {
          showToast(`Brand '${newBrand.name}' created successfully.`, 'success');
          fetchBrands();
          if (onBrandCreated) onBrandCreated(newBrand);
        }}
      />

      {/* Modal: Edit Brand */}
      <EditBrandModal
        isOpen={Boolean(selectedForEdit)}
        brand={selectedForEdit}
        onClose={() => setSelectedForEdit(null)}
        onBrandUpdated={(updated) => {
          showToast(`Brand '${updated.name}' updated successfully.`, 'success');
          fetchBrands();
          if (onBrandUpdated) onBrandUpdated(updated);
        }}
      />

      {/* Modal: View Brand Details */}
      <BrandDetailsModal
        isOpen={Boolean(selectedForView)}
        brandId={selectedForView}
        onClose={() => setSelectedForView(null)}
        onConfigureCalendar={(bpId) => {
          setSelectedForView(null);
          if (onSelectBrandForCalendar) {
            onSelectBrandForCalendar(bpId);
          }
        }}
      />

      {/* Modal: Confirm Permanent Deletion */}
      {deleteConfirmBrand && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-2xl bg-[#1A1A1D] border border-rose-500/30 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">Permanently Delete Brand</h4>
                <p className="text-xs text-[#9CA3AF] font-mono">{deleteConfirmBrand.name} ({deleteConfirmBrand.code})</p>
              </div>
            </div>

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Are you sure you want to permanently delete <strong className="text-white">{deleteConfirmBrand.name}</strong> from the database?
              <br /><br />
              <span className="text-rose-400 font-semibold">Immediate Impact:</span> This brand and its linked process queues will be permanently removed. The website overview charts will update immediately.
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                onClick={() => setDeleteConfirmBrand(null)}
                disabled={deleteLoading}
                className="px-4 py-2 rounded-xl border border-white/10 text-xs font-semibold text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteBrand}
                disabled={deleteLoading}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-lg shadow-rose-600/20 transition-all flex items-center gap-2"
              >
                {deleteLoading ? <span>Deleting...</span> : <span>Delete Permanently</span>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Deactivation / Reactivation */}
      {statusConfirmBrand && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${
                statusConfirmBrand.status === 'ACTIVE'
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
              }`}>
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">
                  {statusConfirmBrand.status === 'ACTIVE' ? 'Deactivate Brand' : 'Reactivate Brand'}
                </h4>
                <p className="text-xs text-[#9CA3AF] font-mono">{statusConfirmBrand.name} ({statusConfirmBrand.code})</p>
              </div>
            </div>

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              {statusConfirmBrand.status === 'ACTIVE' ? (
                <>
                  Are you sure you want to mark this brand as <span className="font-bold text-rose-400">INACTIVE</span>?
                  <br /><br />
                  <span className="text-emerald-400 font-semibold">Historical Safeguard Guarantee:</span> All historical employee assignments, shifts, and past monthly roster records associated with this brand will remain permanently preserved and intact.
                </>
              ) : (
                <>
                  Reactivating this brand will restore it to the active operations catalog and allow new shift scheduling and process attachments.
                </>
              )}
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                onClick={() => setStatusConfirmBrand(null)}
                disabled={statusActionLoading}
                className="px-4 py-2 rounded-xl border border-white/10 text-xs font-semibold text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleToggleStatusConfirm}
                disabled={statusActionLoading}
                className={`px-5 py-2 rounded-xl text-xs font-bold text-white transition-all flex items-center gap-2 ${
                  statusConfirmBrand.status === 'ACTIVE'
                    ? 'bg-rose-600 hover:bg-rose-700 shadow-lg shadow-rose-600/20'
                    : 'bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20'
                }`}
              >
                {statusActionLoading ? (
                  <span>Processing...</span>
                ) : (
                  <span>Confirm {statusConfirmBrand.status === 'ACTIVE' ? 'Deactivation' : 'Reactivation'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


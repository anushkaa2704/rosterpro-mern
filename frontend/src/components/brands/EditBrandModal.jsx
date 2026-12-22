import React, { useState, useEffect } from 'react';
import { brandApi } from '../../services/api';
import { X, Building2, Check, AlertCircle } from 'lucide-react';

export const EditBrandModal = ({ isOpen, onClose, brand, onBrandUpdated }) => {
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    description: '',
    contact_email: '',
    contact_phone: '',
    allocation_type: 'DEDICATED',
    sla_target: 100.0,
    status: 'ACTIVE'
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (brand) {
      setFormData({
        name: brand.name || '',
        code: brand.code || '',
        description: brand.description || '',
        contact_email: brand.contact_email || '',
        contact_phone: brand.contact_phone || '',
        allocation_type: brand.allocation_type || 'DEDICATED',
        sla_target: brand.sla_target !== undefined ? brand.sla_target : 100.0,
        status: brand.status || 'ACTIVE'
      });
      setError(null);
    }
  }, [brand]);

  if (!isOpen || !brand) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'code' ? value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!formData.name.trim()) {
      setError('Brand name is required.');
      return;
    }
    if (!formData.code.trim()) {
      setError('Brand code is required.');
      return;
    }

    setLoading(true);
    try {
      const res = await brandApi.updateBrand(brand.id, {
        ...formData,
        sla_target: parseFloat(formData.sla_target) || 100.0
      });

      if (res.data.success) {
        onBrandUpdated(res.data.brand);
        onClose();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update brand details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-2xl bg-[#1A1A1D] border border-white/10 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#222226]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#950740]/20 text-[#C3073F] border border-[#C3073F]/30">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Edit Brand #{brand.id}</h3>
              <p className="text-xs text-[#9CA3AF]">Update partner information & SLA settings</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 flex items-center gap-2 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                Brand Name <span className="text-[#C3073F]">*</span>
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F] transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                Brand Code <span className="text-[#C3073F]">*</span>
              </label>
              <input
                type="text"
                name="code"
                value={formData.code}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs uppercase font-mono tracking-wider focus:outline-none focus:border-[#C3073F] transition-colors"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
              Description
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows={2}
              className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F] transition-colors resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                Contact Email
              </label>
              <input
                type="email"
                name="contact_email"
                value={formData.contact_email}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F] transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                Contact Phone
              </label>
              <input
                type="text"
                name="contact_phone"
                value={formData.contact_phone}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F] transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                Allocation Model
              </label>
              <select
                name="allocation_type"
                value={formData.allocation_type}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
              >
                <option value="DEDICATED">Dedicated (~80%)</option>
                <option value="SHARED">Shared Resource</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                SLA Target %
              </label>
              <input
                type="number"
                step="0.1"
                min="50"
                max="100"
                name="sla_target"
                value={formData.sla_target}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
                Status
              </label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl bg-[#222226] border border-white/10 text-white text-xs focus:outline-none focus:border-[#C3073F]"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          {/* Footer buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl border border-white/10 text-xs font-semibold text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-[#C3073F] hover:bg-[#950740] text-white text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-[#C3073F]/20 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Update Brand</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditBrandModal;


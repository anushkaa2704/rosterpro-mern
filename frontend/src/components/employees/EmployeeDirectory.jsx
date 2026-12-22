import React, { useState, useEffect } from 'react';
import { employeeManagementApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import AddEmployeeModal from './AddEmployeeModal';
import EditEmployeeModal from './EditEmployeeModal';
import EmployeeProfileModal from './EmployeeProfileModal';
import { 
  Users, 
  UserCheck, 
  UserX, 
  Clock, 
  Search, 
  Filter, 
  Plus, 
  Eye, 
  Edit2, 
  Power, 
  Trash2,
  AlertTriangle,
  ChevronLeft, 
  ChevronRight, 
  ArrowUpDown,
  RefreshCw,
  Building2,
  Layers,
  Sparkles
} from 'lucide-react';

export default function EmployeeDirectory({ isPodLeadScoped = false, onEmployeeChange }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [employees, setEmployees] = useState([]);
  const [stats, setStats] = useState({ totalEmployees: 0, activeEmployees: 0, inactiveEmployees: 0, onLeaveEmployees: 0 });
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Filters state
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState('ALL');
  const [selectedPod, setSelectedPod] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedDesignation, setSelectedDesignation] = useState('ALL');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('ASC');

  // Metadata
  const [pods, setPods] = useState([]);
  const [brands, setBrands] = useState([]);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedForEdit, setSelectedForEdit] = useState(null);
  const [selectedForView, setSelectedForView] = useState(null);
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, employee: null, isDeleting: false });

  // Notification toast
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchMetadata = async () => {
    try {
      const [podsRes, brandsRes] = await Promise.all([
        employeeManagementApi.getPods(),
        employeeManagementApi.getBrands()
      ]);
      if (podsRes.data.success) setPods(podsRes.data.pods);
      if (brandsRes.data.success) setBrands(brandsRes.data.brands);
    } catch (err) {
      console.error('[EmployeeDirectory] Metadata error:', err);
    }
  };

  const fetchEmployees = async (page = pagination.page) => {
    setLoading(true);
    try {
      const params = {
        search: search.trim(),
        role: selectedRole,
        podId: selectedPod,
        status: selectedStatus,
        designation: selectedDesignation,
        sortBy,
        sortOrder,
        page,
        limit: pagination.limit
      };

      const res = await employeeManagementApi.getEmployees(params);
      if (res.data.success) {
        setEmployees(res.data.employees);
        setStats(res.data.stats);
        setPagination(res.data.pagination);
      }
    } catch (err) {
      console.error('[EmployeeDirectory] Fetch error:', err);
      showToast(err.response?.data?.message || 'Failed to load employee directory.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetadata();
  }, []);

  useEffect(() => {
    fetchEmployees(1);
  }, [search, selectedRole, selectedPod, selectedStatus, selectedDesignation, sortBy, sortOrder]);

  const handleToggleStatus = async (employee) => {
    const nextStatus = employee.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await employeeManagementApi.updateEmployeeStatus(employee.id, nextStatus);
      showToast(`${employee.name}'s status changed to ${nextStatus}. Historical records preserved.`);
      fetchEmployees(pagination.page);
      if (onEmployeeChange) onEmployeeChange();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update status.', 'error');
    }
  };

  const handleDeleteEmployee = async () => {
    if (!deleteModal.employee) return;
    setDeleteModal(prev => ({ ...prev, isDeleting: true }));
    try {
      await employeeManagementApi.deleteEmployee(deleteModal.employee.id);
      showToast(`Employee '${deleteModal.employee.name}' permanently deleted.`);
      setDeleteModal({ isOpen: false, employee: null, isDeleting: false });
      fetchEmployees(pagination.page);
      if (onEmployeeChange) onEmployeeChange();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete employee.', 'error');
      setDeleteModal(prev => ({ ...prev, isDeleting: false }));
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            ACTIVE
          </span>
        );
      case 'INACTIVE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
            INACTIVE
          </span>
        );
      case 'ON_LEAVE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            ON LEAVE
          </span>
        );
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] bg-white/10 text-white">{status}</span>;
    }
  };

  // Distinct designations for dropdown filter
  const designationsList = [
    'Customer Support Specialist',
    'Senior Customer Support Specialist',
    'Customer Support Executive',
    'Senior Support Executive',
    'Cart Conversion Specialist',
    'Conversion Specialist',
    'Conversion Associate',
    'Retention Associate',
    'Retention Executive',
    'Retention Specialist',
    'Logistics & NDR Coordinator',
    'NDR Specialist',
    'NDR Associate',
    'NDR Coordinator'
  ];

  return (
    <div className="space-y-6 font-sans">
      
      {/* Toast Alert */}
      {toast && (
        <div className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold shadow-2xl transition-all ${
          toast.type === 'success' 
            ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300' 
            : 'bg-rose-950/80 border-rose-500/60 text-rose-300'
        }`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-white/60 hover:text-white">✕</button>
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#202024] p-5 rounded-2xl border border-white/10">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-[#C3073F]" />
            Employee Management
          </h2>
          <p className="text-xs text-[#9CA3AF] mt-0.5">
            Manage your workforce, employee profiles and pod assignments.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchEmployees(pagination.page)}
            className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-[#9CA3AF] hover:text-white border border-white/10 transition-colors cursor-pointer"
            title="Refresh Directory"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {isAdmin && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#950740] to-[#C3073F] text-white text-xs font-bold uppercase tracking-wider hover:from-[#800536] hover:to-[#a80636] shadow-[0_0_20px_rgba(195,7,63,0.35)] transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Employee / Pod Lead</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Statistics Cards (Calculated from actual database records) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#202024] border border-white/10">
          <div className="flex items-center justify-between text-[#9CA3AF] text-[11px] font-semibold uppercase tracking-wider">
            <span>Total Employees</span>
            <Users className="w-4 h-4 text-white/50" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-1.5">{stats.totalEmployees}</div>
          <div className="text-[10px] text-[#9CA3AF] mt-1">Live active database count</div>
        </div>

        <div className="p-4 rounded-xl bg-[#202024] border border-white/10">
          <div className="flex items-center justify-between text-[#9CA3AF] text-[11px] font-semibold uppercase tracking-wider">
            <span>Active Employees</span>
            <UserCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 mt-1.5">{stats.activeEmployees}</div>
          <div className="text-[10px] text-emerald-400/80 mt-1 font-semibold">Ready for shift scheduling</div>
        </div>

        <div className="p-4 rounded-xl bg-[#202024] border border-white/10">
          <div className="flex items-center justify-between text-[#9CA3AF] text-[11px] font-semibold uppercase tracking-wider">
            <span>Inactive Employees</span>
            <UserX className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-extrabold text-rose-400 mt-1.5">{stats.inactiveEmployees}</div>
          <div className="text-[10px] text-[#9CA3AF] mt-1">Preserved historical rosters</div>
        </div>

        <div className="p-4 rounded-xl bg-[#202024] border border-white/10">
          <div className="flex items-center justify-between text-[#9CA3AF] text-[11px] font-semibold uppercase tracking-wider">
            <span>Employees on Leave</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-extrabold text-amber-300 mt-1.5">{stats.onLeaveEmployees}</div>
          <div className="text-[10px] text-amber-400/80 mt-1">Temporary excused absence</div>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="p-4 rounded-2xl bg-[#202024] border border-white/10 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, employee ID, email, phone, or brand..."
            className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F]"
          />
        </div>

        {/* Filters Group */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Role Filter (Admin only) */}
          {isAdmin && (
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
            >
              <option value="ALL">All Roles (Specialists & Leads)</option>
              <option value="EMPLOYEE">Employees (Specialists)</option>
              <option value="POD_LEAD">Pod Leads (Supervisors)</option>
            </select>
          )}

          {/* Pod Filter (Only for Admin; Pod Lead is fixed to their pod) */}
          {!isPodLeadScoped && (
            <select
              value={selectedPod}
              onChange={(e) => setSelectedPod(e.target.value)}
              className="bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
            >
              <option value="ALL">All Pods</option>
              {pods.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="ON_LEAVE">On Leave</option>
          </select>

          {/* Designation Filter */}
          <select
            value={selectedDesignation}
            onChange={(e) => setSelectedDesignation(e.target.value)}
            className="bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
          >
            <option value="ALL">All Designations</option>
            {designationsList.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="bg-[#1A1A1D] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#C3073F]"
          >
            <option value="name">Sort by Name</option>
            <option value="employee_id">Sort by Employee ID</option>
            <option value="joining_date">Sort by Joining Date</option>
            <option value="status">Sort by Status</option>
          </select>

          {/* Sort Order Toggle */}
          <button
            onClick={() => setSortOrder(prev => prev === 'ASC' ? 'DESC' : 'ASC')}
            className="p-2 rounded-xl bg-[#1A1A1D] border border-white/15 text-[#9CA3AF] hover:text-white transition-colors"
            title={`Order: ${sortOrder}`}
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Employee Table */}
      <div className="bg-[#202024] border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#18181C] text-[#9CA3AF] uppercase text-[10px] border-b border-white/10 tracking-wider">
              <tr>
                <th className="px-4 py-3 font-semibold">Employee ID</th>
                <th className="px-4 py-3 font-semibold">Employee Name</th>
                <th className="px-4 py-3 font-semibold">Email & Phone</th>
                <th className="px-4 py-3 font-semibold">Designation</th>
                <th className="px-4 py-3 font-semibold">Pod</th>
                <th className="px-4 py-3 font-semibold">Pod Lead</th>
                <th className="px-4 py-3 font-semibold">Assigned Brand</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                <tr>
                  <td colSpan="9" className="px-4 py-12 text-center text-xs text-[#9CA3AF]">
                    <div className="w-6 h-6 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <span>Loading workforce records...</span>
                  </td>
                </tr>
              ) : employees.length > 0 ? (
                employees.map(emp => (
                  <tr key={emp.id} className="hover:bg-white/5 transition-colors group">
                    {/* 1. Employee ID */}
                    <td className="px-4 py-3 font-mono font-bold text-white text-[11px]">
                      {emp.employee_id || `ID #${emp.id}`}
                    </td>

                    {/* 2. Employee Name & Avatar & Role Badge */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-[#8F2232] to-[#C3073F] flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                          {emp.name.split(' ').map(n => n[0]).join('')}
                        </div>
                        <div>
                          <div className="font-bold text-white group-hover:text-[#FF85A1] transition-colors flex items-center gap-1.5">
                            <span>{emp.name}</span>
                            {emp.role === 'POD_LEAD' || emp.role_id === 2 ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#8F2232]/50 text-[#F4978E] border border-[#8F2232]">
                                POD LEAD
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-white/10 text-white/70">
                                EMPLOYEE
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* 3. Email & Phone */}
                    <td className="px-4 py-3 text-[#D1D5DB]">
                      <div>{emp.email}</div>
                      <div className="text-[10px] text-[#9CA3AF] mt-0.5">{emp.phone || 'No phone'}</div>
                    </td>

                    {/* 4. Designation & Dept */}
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white/90">{emp.designation}</div>
                      <div className="text-[10px] text-[#9CA3AF] mt-0.5">{emp.department}</div>
                    </td>

                    {/* 5. Pod */}
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white/10 text-white/80">
                        {emp.pod_code || emp.pod_name || 'Unassigned'}
                      </span>
                    </td>

                    {/* 6. Pod Lead */}
                    <td className="px-4 py-3 text-white/90 font-medium text-[11px]">
                      {emp.pod_lead_name || 'Assigned Lead'}
                    </td>

                    {/* 7. Assigned Brand */}
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">
                        {emp.primary_brand_name || 'Floating'}
                      </div>
                      <div className="text-[10px] text-[#FF85A1]">
                        {emp.primary_process_code || 'CS'} • {emp.assignment_type || 'DEDICATED'}
                      </div>
                    </td>

                    {/* 8. Status */}
                    <td className="px-4 py-3">
                      {getStatusBadge(emp.status)}
                    </td>

                    {/* 9. Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {/* View Profile */}
                        <button
                          onClick={() => setSelectedForView(emp.id)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-[#D1D5DB] hover:text-white transition-colors cursor-pointer"
                          title="View Profile"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {/* Edit (Admin or permitted Pod Lead) */}
                        <button
                          onClick={() => setSelectedForEdit(emp)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-[#D1D5DB] hover:text-white transition-colors cursor-pointer"
                          title="Edit Employee"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {/* Deactivate / Activate Toggle (Admin only) */}
                        {isAdmin && (
                          <>
                            <button
                              onClick={() => handleToggleStatus(emp)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                emp.status === 'ACTIVE'
                                  ? 'bg-amber-950/40 text-amber-300 hover:bg-amber-900/60'
                                  : 'bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/60'
                              }`}
                              title={emp.status === 'ACTIVE' ? 'Deactivate Employee' : 'Activate Employee'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => setDeleteModal({ isOpen: true, employee: emp, isDeleting: false })}
                              className="p-1.5 rounded-lg bg-rose-950/40 text-rose-400 hover:bg-rose-900/60 hover:text-white transition-colors cursor-pointer"
                              title="Delete Employee Permanently"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="px-4 py-12 text-center text-xs text-[#9CA3AF]">
                    No employees found matching the filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-6 py-4 bg-[#18181C] border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#9CA3AF]">
          <div>
            Showing <strong className="text-white">{employees.length}</strong> of{' '}
            <strong className="text-white">{pagination.total}</strong> employees
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchEmployees(pagination.page - 1)}
              disabled={pagination.page <= 1 || loading}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white flex items-center gap-1 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <span className="px-2 font-mono font-bold text-white">
              Page {pagination.page} / {pagination.totalPages}
            </span>

            <button
              onClick={() => fetchEmployees(pagination.page + 1)}
              disabled={pagination.page >= pagination.totalPages || loading}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-white flex items-center gap-1 transition-colors"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      <AddEmployeeModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onEmployeeCreated={(newEmp) => {
          const roleLabel = newEmp?.role === 'POD_LEAD' ? 'Pod Lead' : 'Employee';
          showToast(`${roleLabel} ${newEmp?.name || 'account'} created in database! Initial password: ${newEmp?.initialPassword || 'Configured'}`);
          fetchEmployees(1);
          if (onEmployeeChange) onEmployeeChange();
        }}
        pods={pods}
        brands={brands}
      />

      <EditEmployeeModal
        isOpen={!!selectedForEdit}
        employee={selectedForEdit}
        onClose={() => setSelectedForEdit(null)}
        onEmployeeUpdated={(msg) => {
          showToast(msg || 'Employee details updated successfully!');
          fetchEmployees(pagination.page);
          if (onEmployeeChange) onEmployeeChange();
        }}
        pods={pods}
        brands={brands}
      />

      <EmployeeProfileModal
        isOpen={!!selectedForView}
        employeeId={selectedForView}
        onClose={() => setSelectedForView(null)}
      />

      {/* Delete Confirmation Modal */}
      {deleteModal.isOpen && deleteModal.employee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#1A1A1D] border border-rose-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Delete Employee Account</h3>
                <p className="text-xs text-rose-300/80">Permanent Relational Database Removal</p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#9CA3AF]">Employee:</span>
                <span className="font-semibold text-white">{deleteModal.employee.name} ({deleteModal.employee.employee_id})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9CA3AF]">Email:</span>
                <span className="font-mono text-white/90">{deleteModal.employee.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9CA3AF]">Pod:</span>
                <span className="font-semibold text-[#FF4D6D]">{deleteModal.employee.pod_name || 'Unassigned'}</span>
              </div>
            </div>

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Are you sure you want to permanently delete this account? This will cascade and cleanly remove all pod memberships, brand assignments, shifts, and leave records from the database. Organization graphs will update immediately.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModal({ isOpen: false, employee: null, isDeleting: false })}
                disabled={deleteModal.isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteEmployee}
                disabled={deleteModal.isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-lg shadow-rose-900/40"
              >
                {deleteModal.isDeleting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Permanently</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}


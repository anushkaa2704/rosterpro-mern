import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Interceptor to attach JWT token to all requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('rosterpro_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Interceptor to handle authentication expiration (401)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('rosterpro_token');
      localStorage.removeItem('rosterpro_user');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Auth Endpoints
export const authApi = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  demoLogin: (role) => api.post('/auth/demo-login', { role }),
  getMe: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout')
};

// Employee Management Module Endpoints (Phase 2)
export const employeeManagementApi = {
  getEmployees: (params) => api.get('/employees', { params }),
  getEmployeeById: (id) => api.get(`/employees/${id}`),
  createEmployee: (data) => api.post('/employees', data),
  updateEmployee: (id, data) => api.put(`/employees/${id}`, data),
  updateEmployeeStatus: (id, status) => api.patch(`/employees/${id}/status`, { status }),
  deleteEmployee: (id) => api.delete(`/employees/${id}`),
  getAssignments: (id) => api.get(`/employees/${id}/assignments`),
  addAssignment: (id, data) => api.post(`/employees/${id}/assignments`, data),
  updateAssignment: (id, assignmentId, data) => api.put(`/employees/${id}/assignments/${assignmentId}`, data),
  deleteAssignment: (id, assignmentId) => api.delete(`/employees/${id}/assignments/${assignmentId}`),
  getPods: () => api.get('/admin/pods'),
  getBrands: () => api.get('/admin/brands')
};

// Admin Endpoints
export const adminApi = {
  getMetrics: () => api.get('/admin/metrics'),
  getEmployees: (params) => api.get('/employees', { params }),
  toggleEmployeeStatus: (id, status) => api.patch(`/employees/${id}/status`, { status }),
  deleteEmployee: (id) => api.delete(`/admin/employees/${id}`),
  getPods: () => api.get('/admin/pods'),
  getBrands: () => api.get('/admin/brands'),
  deleteBrand: (id) => api.delete(`/admin/brands/${id}`),
  systemReset: () => api.post('/admin/system-reset'),
  reseedAssessment: () => api.post('/admin/reseed-assessment'),
  getLeaves: (status) => api.get('/admin/leaves', { params: { status } }),
  reviewLeave: (leaveId, status, reviewNotes) => api.patch(`/admin/leaves/${leaveId}/review`, { status, reviewNotes }),
  getFullRoster: (month, podId, brandId) => api.get('/admin/roster', { params: { month, podId, brandId } }),
  getAuditLogs: (limit = 50) => api.get('/admin/audit-logs', { params: { limit } }),
  getAnalytics: (params) => api.get('/admin/analytics', { params })
};

// Pod Lead Endpoints
export const podLeadApi = {
  getMyPod: () => api.get('/pod-lead/pod'),
  getMembers: () => api.get('/pod-lead/members'),
  getRoster: (month) => api.get('/pod-lead/roster', { params: { month } }),
  getLeaves: () => api.get('/pod-lead/leaves'),
  recommendLeave: (leaveId, recommendation, notes) => api.patch(`/pod-lead/leaves/${leaveId}/recommend`, { recommendation, notes }),
  submitChangeRequest: (data) => api.post('/pod-lead/change-request', data),
  getChangeRequests: () => api.get('/pod-lead/change-requests'),
  getPodMetrics: () => api.get('/pod-lead/metrics'),
  getPodAnalytics: (params) => api.get('/pod-lead/analytics', { params })
};

export const podApi = {
  getPods: () => api.get('/admin/pods')
};

// Brand Management API (Phase 3)
export const brandApi = {
  getBrands: (params) => api.get('/brands', { params }),
  getBrandById: (id) => api.get(`/brands/${id}`),
  createBrand: (data) => api.post('/brands', data),
  updateBrand: (id, data) => api.put(`/brands/${id}`, data),
  updateBrandStatus: (id, status) => api.patch(`/brands/${id}/status`, { status }),
  deleteBrand: (id) => api.delete(`/brands/${id}`),
  getBrandProcesses: (brandId) => api.get(`/brands/${brandId}/processes`),
  addProcessToBrand: (brandId, data) => api.post(`/brands/${brandId}/processes`, data)
};

// Process Management API (Phase 3)
export const processApi = {
  getCatalogProcesses: () => api.get('/processes'),
  createCatalogProcess: (data) => api.post('/processes', data),
  updateBrandProcess: (id, data) => api.put(`/processes/${id}`, data),
  updateBrandProcessStatus: (id, status) => api.patch(`/processes/${id}/status`, { status })
};

// Operating Calendar & Staffing API (Phase 3)
export const calendarApi = {
  getAllHolidays: (month) => api.get('/calendars/holidays/all', { params: { month } }),
  getCalendar: (processId, brandId) => api.get(`/processes/${processId}/calendar`, { params: { brandId } }),
  updateWeeklySchedule: (processId, data, brandId) => api.put(`/processes/${processId}/calendar`, data, { params: { brandId } }),
  getCalendarPreview: (processId, month, brandId) => api.get(`/processes/${processId}/calendar/preview`, { params: { month, brandId } }),
  addHoliday: (processId, data, brandId) => api.post(`/processes/${processId}/calendar/holidays`, data, { params: { brandId } }),
  updateHoliday: (processId, holidayId, data) => api.put(`/processes/${processId}/calendar/holidays/${holidayId}`, data),
  deleteHoliday: (processId, holidayId) => api.delete(`/processes/${processId}/calendar/holidays/${holidayId}`),
  addOverride: (processId, data, brandId) => api.post(`/processes/${processId}/calendar/overrides`, data, { params: { brandId } }),
  updateOverride: (processId, overrideId, data) => api.put(`/processes/${processId}/calendar/overrides/${overrideId}`, data),
  deleteOverride: (processId, overrideId) => api.delete(`/processes/${processId}/calendar/overrides/${overrideId}`)
};

// Workforce Brand/Process Assignments API (Phase 3)
export const assignmentApi = {
  getAssignments: (params) => api.get('/assignments', { params }),
  createAssignment: (data) => api.post('/assignments', data),
  updateAssignment: (id, data) => api.put(`/assignments/${id}`, data),
  updateAssignmentStatus: (id, status) => api.patch(`/assignments/${id}/status`, { status }),
  deleteAssignment: (id) => api.delete(`/assignments/${id}`)
};

// Employee Endpoints
export const employeeApi = {
  getProfile: () => api.get('/employee/profile'),
  getMyRoster: (month) => api.get('/employee/roster', { params: { month } }),
  getMyLeaves: () => api.get('/employee/leaves'),
  submitLeave: (data) => api.post('/employee/leaves', data),
  getAvailability: () => api.get('/employee/availability'),
  updateAvailability: (data) => api.post('/employee/availability', data),
  getEmployees: (params) => api.get('/employees', { params })
};

// Leave Management API (Phase 4)
export const leaveApi = {
  getLeaves: (params) => api.get('/leaves', { params }),
  applyLeave: (data) => api.post('/leaves', data),
  cancelLeave: (id) => api.post(`/leaves/${id}/cancel`),
  approveLeave: (id, comments) => api.post(`/leaves/${id}/approve`, { comments }),
  rejectLeave: (id, comments) => api.post(`/leaves/${id}/reject`, { comments }),
  getBalances: (userId, year) => api.get(userId ? `/leaves/balances/${userId}` : '/leaves/balances', { params: { year } }),
  getPolicies: () => api.get('/leave-policies'),
  savePolicy: (data) => api.post('/leave-policies', data)
};

// Weekly Off Management API (Phase 4)
export const weeklyOffApi = {
  getWeeklyOffs: (employeeId) => api.get(`/weekly-offs/employee/${employeeId}`),
  configureWeeklyOff: (employeeId, data) => api.post(`/weekly-offs/employee/${employeeId}`, data),
  updateWeeklyOff: (id, data) => api.put(`/weekly-offs/${id}`, data),
  deleteWeeklyOff: (id) => api.delete(`/weekly-offs/${id}`)
};

// Compensatory Off (Comp-Off) API (Phase 4)
export const compoffApi = {
  getBalance: (userId) => api.get(userId ? `/compoff/balance/${userId}` : '/compoff/balance'),
  requestEarning: (data) => api.post('/compoff/earnings', data),
  approveEarning: (id, comments, expiry_date) => api.post(`/compoff/earnings/${id}/approve`, { comments, expiry_date }),
  rejectEarning: (id, comments) => api.post(`/compoff/earnings/${id}/reject`, { comments }),
  requestUsage: (data) => api.post('/compoff/usages', data),
  approveUsage: (id, comments) => api.post(`/compoff/usages/${id}/approve`, { comments }),
  rejectUsage: (id, comments) => api.post(`/compoff/usages/${id}/reject`, { comments }),
  cancelUsage: (id) => api.post(`/compoff/usages/${id}/cancel`)
};

// Availability Resolution & Impact Engine API (Phase 4)
export const availabilityApi = {
  getDateAvailability: (date, podId, brandId) => api.get('/availability/date', { params: { date, podId, brandId } }),
  getMatrix: (year, month, podId, brandId) => api.get('/availability/matrix', { params: { year, month, podId, brandId } }),
  getEmployeeMonth: (userId, year, month) => api.get(`/availability/employee/${userId}`, { params: { year, month } }),
  previewCoverageImpact: (data) => api.post('/availability/coverage-preview', data),
  checkConflicts: (userId, date) => api.get('/availability/conflicts', { params: { userId, date } }),
  getRestrictions: (userId) => api.get('/availability/restrictions', { params: { userId } }),
  createRestriction: (data) => api.post('/availability/restrictions', data),
  deleteRestriction: (id) => api.delete(`/availability/restrictions/${id}`)
};

export const notificationApi = {
  getNotifications: (params) => api.get('/notifications', { params }),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.post('/notifications/read-all')
};

export const rosterApi = {
  getHolidays: (month) => api.get('/calendars/holidays/all', { params: { month } }),
  preValidate: (data) => api.post('/rosters/pre-validate', data),
  generate: (data) => api.post('/rosters/generate', data),
  getRosters: (params) => api.get('/rosters', { params }),
  getRosterById: (id) => api.get(`/rosters/${id}`),
  getAssignments: (id, params) => api.get(`/rosters/${id}/assignments`, { params }),
  getCoverage: (id, params) => api.get(`/rosters/${id}/coverage`, { params }),
  getConflicts: (id, params) => api.get(`/rosters/${id}/conflicts`, { params }),
  resolveConflict: (id, conflictId, data) => api.patch(`/rosters/${id}/conflicts/${conflictId}/resolve`, data),
  dismissConflict: (id, conflictId, data) => api.patch(`/rosters/${id}/conflicts/${conflictId}/dismiss`, data),
  validate: (id, data) => api.post(`/rosters/${id}/validate`, data),
  publish: (id, data) => api.post(`/rosters/${id}/publish`, data),
  regenerate: (id, data) => api.post(`/rosters/${id}/regenerate`, data),
  getVersions: (id) => api.get(`/rosters/${id}/versions`),
  compareVersions: (id, v1, v2) => api.get(`/rosters/${id}/compare`, { params: { v1, v2 } }),
  addAssignment: (id, data) => api.post(`/rosters/${id}/assignments`, data),
  replaceAssignment: (id, assignmentId, data) => api.patch(`/rosters/${id}/assignments/${assignmentId}`, data),
  removeAssignment: (id, assignmentId, data) => api.delete(`/rosters/${id}/assignments/${assignmentId}`, { data }),
  exportAssignmentsCsv: (id, params) => api.get(`/rosters/${id}/export/assignments`, { params, responseType: 'blob' }),
  exportCoverageCsv: (id, params) => api.get(`/rosters/${id}/export/coverage`, { params, responseType: 'blob' })
};

export default api;

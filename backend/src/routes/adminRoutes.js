import { Router } from 'express';
import { adminController } from '../controllers/adminController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = Router();

// Protect all admin routes with authentication and strict ADMIN role authorization
router.use(authenticateUser);
router.use(authorizeRole(['ADMIN']));

router.get('/metrics', adminController.getMetrics);
router.get('/analytics', adminController.getAnalytics);
router.get('/employees', adminController.getEmployees);
router.post('/employees', adminController.createEmployee);
router.put('/employees/:id', adminController.updateEmployee);
router.get('/pods', adminController.getPods);
router.get('/brands', adminController.getBrands);
router.get('/leaves', adminController.getLeaveRequests);
router.put('/leaves/:id', adminController.reviewLeaveRequest);
router.patch('/leaves/:id/review', adminController.reviewLeaveRequest);
router.get('/rosters', adminController.getRosterSchedule);
router.get('/roster', adminController.getRosterSchedule);
router.get('/audit-logs', adminController.getAuditLogs);
router.get('/audit_logs', adminController.getAuditLogs);
router.delete('/employees/:id', adminController.deleteEmployee);
router.delete('/brands/:id', adminController.deleteBrand);
router.post('/system-reset', adminController.systemReset);
router.post('/reseed-assessment', adminController.reseedAssessment);

export default router;


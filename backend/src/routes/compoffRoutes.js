import express from 'express';
import { compoffController } from '../controllers/compoffController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

// Comp-off balances & records
router.get('/balance', authenticateUser, compoffController.getEmployeeBalance);
router.get('/balance/:userId', authenticateUser, compoffController.getEmployeeBalance);

// Earnings workflow
router.post('/earnings', authenticateUser, compoffController.requestEarning);
router.post('/earnings/:id/approve', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), compoffController.approveEarning);
router.post('/earnings/:id/reject', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), compoffController.rejectEarning);

// Usages workflow
router.post('/usages', authenticateUser, compoffController.requestUsage);
router.post('/usages/:id/approve', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), compoffController.approveUsage);
router.post('/usages/:id/reject', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), compoffController.rejectUsage);
router.post('/usages/:id/cancel', authenticateUser, compoffController.cancelUsage);

export default router;


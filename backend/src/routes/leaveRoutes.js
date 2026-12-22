import express from 'express';
import { leaveController } from '../controllers/leaveController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

// Leave requests
router.get('/', authenticateUser, leaveController.getLeaveRequests);
router.post('/', authenticateUser, leaveController.applyLeave);
router.post('/:id/cancel', authenticateUser, leaveController.cancelLeave);
router.post('/:id/approve', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), leaveController.approveLeave);
router.post('/:id/reject', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), leaveController.rejectLeave);

// Leave balances
router.get('/balances', authenticateUser, leaveController.getEmployeeBalances);
router.get('/balances/:userId', authenticateUser, leaveController.getEmployeeBalances);

export default router;


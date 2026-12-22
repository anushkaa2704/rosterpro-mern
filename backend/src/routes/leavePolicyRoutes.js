import express from 'express';
import { leaveController } from '../controllers/leaveController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

router.get('/', authenticateUser, leaveController.getLeavePolicies);
router.post('/', authenticateUser, authorizeRole(['ADMIN']), leaveController.saveLeavePolicy);

export default router;


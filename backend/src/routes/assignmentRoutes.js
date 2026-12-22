import express from 'express';
import { assignmentController } from '../controllers/assignmentController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

// List assignments with RBAC scoping (Admin: all, Pod Lead: pod members, Employee: own)
router.get('/', authenticateUser, assignmentController.getAssignments);

// Admin & Pod Lead assignment operations (Pod Leads scoped to their pod)
router.post('/', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), assignmentController.createAssignment);
router.put('/:id', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), assignmentController.updateAssignment);
router.patch('/:id/status', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), assignmentController.updateAssignmentStatus);
router.delete('/:id', authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD']), assignmentController.deleteAssignment);

export default router;


import { Router } from 'express';
import { podLeadController } from '../controllers/podLeadController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = Router();

// Protect all Pod Lead routes with authentication and strict role check
router.use(authenticateUser);
router.use(authorizeRole(['POD_LEAD', 'ADMIN']));

router.get('/pod', podLeadController.getMyPod);
router.get('/metrics', podLeadController.getPodMetrics);
router.get('/analytics', podLeadController.getPodAnalytics);
router.get('/members', podLeadController.getPodMembers);
router.get('/roster', podLeadController.getPodRoster);
router.get('/leaves', podLeadController.getPodLeaves);
router.put('/leaves/:id/recommend', podLeadController.recommendLeave);
router.patch('/leaves/:id/recommend', podLeadController.recommendLeave);
router.post('/change-requests', podLeadController.submitChangeRequest);
router.post('/change-request', podLeadController.submitChangeRequest);
router.get('/change-requests', podLeadController.getChangeRequests);
router.get('/change-request', podLeadController.getChangeRequests);

export default router;


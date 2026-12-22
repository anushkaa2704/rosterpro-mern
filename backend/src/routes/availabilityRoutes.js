import express from 'express';
import { availabilityController } from '../controllers/availabilityController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

router.use(authenticateUser, authorizeRole(['ADMIN', 'POD_LEAD', 'EMPLOYEE']));

// Computed Availability
router.get('/date', availabilityController.getDateAvailability);
router.get('/matrix', availabilityController.getAvailabilityMatrix);
router.get('/employee/:userId', availabilityController.getEmployeeMonthAvailability);

// Conflict checking & Coverage impact
router.get('/conflicts', availabilityController.checkConflicts);
router.post('/coverage-preview', availabilityController.previewCoverageImpact);

// Restrictions management
router.get('/restrictions', availabilityController.getRestrictions);
router.post('/restrictions', authorizeRole(['ADMIN']), availabilityController.createRestriction);
router.delete('/restrictions/:id', authorizeRole(['ADMIN']), availabilityController.deleteRestriction);

export default router;


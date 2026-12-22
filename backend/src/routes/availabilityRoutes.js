import express from 'express';
import { availabilityController } from '../controllers/availabilityController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

// Computed Availability
router.get('/date', authenticateUser, availabilityController.getDateAvailability);
router.get('/matrix', authenticateUser, availabilityController.getAvailabilityMatrix);
router.get('/employee/:userId', authenticateUser, availabilityController.getEmployeeMonthAvailability);

// Conflict checking & Coverage impact
router.get('/conflicts', authenticateUser, availabilityController.checkConflicts);
router.post('/coverage-preview', authenticateUser, availabilityController.previewCoverageImpact);

// Restrictions management
router.get('/restrictions', authenticateUser, availabilityController.getRestrictions);
router.post('/restrictions', authenticateUser, authorizeRole(['ADMIN']), availabilityController.createRestriction);
router.delete('/restrictions/:id', authenticateUser, authorizeRole(['ADMIN']), availabilityController.deleteRestriction);

export default router;


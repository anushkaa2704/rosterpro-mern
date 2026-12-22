import { Router } from 'express';
import { employeeController } from '../controllers/employeeController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = Router();

// Protect all employee routes with authentication and role verification
router.use(authenticateUser);
router.use(authorizeRole(['EMPLOYEE', 'POD_LEAD', 'ADMIN']));

router.get('/profile', employeeController.getProfile);
router.get('/roster', employeeController.getMyRoster);
router.get('/leaves', employeeController.getMyLeaves);
router.post('/leaves', employeeController.submitLeave);
router.get('/availability', employeeController.getMyAvailability);
router.post('/availability', employeeController.updateAvailability);

export default router;


import express from 'express';
import { weeklyOffController } from '../controllers/weeklyOffController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

router.get('/employee/:employeeId', authenticateUser, weeklyOffController.getEmployeeWeeklyOffs);
router.post('/employee/:employeeId', authenticateUser, authorizeRole(['ADMIN']), weeklyOffController.configureWeeklyOff);
router.put('/:id', authenticateUser, authorizeRole(['ADMIN']), weeklyOffController.updateWeeklyOff);
router.delete('/:id', authenticateUser, authorizeRole(['ADMIN']), weeklyOffController.deleteWeeklyOff);

export default router;


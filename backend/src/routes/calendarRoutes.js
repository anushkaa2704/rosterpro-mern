import express from 'express';
import { calendarController } from '../controllers/calendarController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

// Global Holidays endpoint
router.get('/holidays/all', authenticateUser, calendarController.getAllHolidays);

// Direct calendar endpoints by brand-process ID
router.get('/:processId', authenticateUser, calendarController.getCalendar);
router.put('/:processId', authenticateUser, authorizeRole(['ADMIN']), calendarController.updateWeeklySchedule);
router.get('/:processId/preview', authenticateUser, calendarController.getCalendarPreview);

// Holiday Management
router.post('/:processId/holidays', authenticateUser, authorizeRole(['ADMIN']), calendarController.addHoliday);
router.put('/:processId/holidays/:holidayId', authenticateUser, authorizeRole(['ADMIN']), calendarController.updateHoliday);
router.delete('/:processId/holidays/:holidayId', authenticateUser, authorizeRole(['ADMIN']), calendarController.deleteHoliday);

// Date Overrides Management
router.post('/:processId/overrides', authenticateUser, authorizeRole(['ADMIN']), calendarController.addOverride);
router.put('/:processId/overrides/:overrideId', authenticateUser, authorizeRole(['ADMIN']), calendarController.updateOverride);
router.delete('/:processId/overrides/:overrideId', authenticateUser, authorizeRole(['ADMIN']), calendarController.deleteOverride);

export default router;


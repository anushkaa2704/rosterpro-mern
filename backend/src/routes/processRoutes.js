import express from 'express';
import { processController } from '../controllers/processController.js';
import { calendarController } from '../controllers/calendarController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

// Master Catalog
router.get('/', authenticateUser, processController.getProcesses);
router.post('/', authenticateUser, authorizeRole(['ADMIN']), processController.createCatalogProcess);

// Brand Process Updates
router.put('/:id', authenticateUser, authorizeRole(['ADMIN']), processController.updateBrandProcess);
router.patch('/:id/status', authenticateUser, authorizeRole(['ADMIN']), processController.updateBrandProcessStatus);

// Operating Calendars for Process / Brand-Process
router.get('/:processId/calendar', authenticateUser, calendarController.getCalendar);
router.put('/:processId/calendar', authenticateUser, authorizeRole(['ADMIN']), calendarController.updateWeeklySchedule);
router.get('/:processId/calendar/preview', authenticateUser, calendarController.getCalendarPreview);

// Holiday Management
router.post('/:processId/calendar/holidays', authenticateUser, authorizeRole(['ADMIN']), calendarController.addHoliday);
router.put('/:processId/calendar/holidays/:holidayId', authenticateUser, authorizeRole(['ADMIN']), calendarController.updateHoliday);
router.delete('/:processId/calendar/holidays/:holidayId', authenticateUser, authorizeRole(['ADMIN']), calendarController.deleteHoliday);

// Date Overrides Management
router.post('/:processId/calendar/overrides', authenticateUser, authorizeRole(['ADMIN']), calendarController.addOverride);
router.put('/:processId/calendar/overrides/:overrideId', authenticateUser, authorizeRole(['ADMIN']), calendarController.updateOverride);
router.delete('/:processId/calendar/overrides/:overrideId', authenticateUser, authorizeRole(['ADMIN']), calendarController.deleteOverride);

export default router;


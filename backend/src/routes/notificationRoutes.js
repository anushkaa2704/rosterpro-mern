import express from 'express';
import { notificationController } from '../controllers/notificationController.js';
import { authenticateUser } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticateUser, notificationController.getNotifications);
router.patch('/:id/read', authenticateUser, notificationController.markRead);
router.post('/read-all', authenticateUser, notificationController.markAllRead);

export default router;


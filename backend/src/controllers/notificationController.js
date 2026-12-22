import { notificationService } from '../services/notificationService.js';

export const notificationController = {
  getNotifications: (req, res) => {
    try {
      const { limit = 50 } = req.query;
      const result = notificationService.getNotifications({
        userId: req.user.id,
        role: req.user.role,
        podId: req.user.podId,
        limit
      });
      return res.json({ success: true, ...result });
    } catch (err) {
      console.error('[notificationController.getNotifications Error]', err);
      return res.status(500).json({ success: false, message: 'Failed to retrieve notifications.' });
    }
  },

  markRead: (req, res) => {
    try {
      const { id } = req.params;
      const success = notificationService.markAsRead(id, req.user.id, req.user.role);
      return res.json({ success });
    } catch (err) {
      console.error('[notificationController.markRead Error]', err);
      return res.status(500).json({ success: false, message: 'Failed to mark notification as read.' });
    }
  },

  markAllRead: (req, res) => {
    try {
      const success = notificationService.markAllAsRead(req.user.id, req.user.role, req.user.podId);
      return res.json({ success });
    } catch (err) {
      console.error('[notificationController.markAllRead Error]', err);
      return res.status(500).json({ success: false, message: 'Failed to mark all as read.' });
    }
  },

  markAsRead: (req, res) => notificationController.markRead(req, res),
  markAllAsRead: (req, res) => notificationController.markAllRead(req, res)
};

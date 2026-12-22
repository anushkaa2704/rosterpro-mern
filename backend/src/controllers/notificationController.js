import { notificationService } from '../services/notificationService.js';

export const notificationController = {
  getNotifications: async (req, res) => {
    try {
      const { limit = 50 } = req.query;
      const result = await notificationService.getNotifications({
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

  markRead: async (req, res) => {
    try {
      const { id } = req.params;
      const success = await notificationService.markAsRead(id, req.user.id, req.user.role);
      return res.json({ success });
    } catch (err) {
      console.error('[notificationController.markRead Error]', err);
      return res.status(500).json({ success: false, message: 'Failed to mark notification as read.' });
    }
  },

  markAllRead: async (req, res) => {
    try {
      const success = await notificationService.markAllAsRead(req.user.id, req.user.role, req.user.podId);
      return res.json({ success });
    } catch (err) {
      console.error('[notificationController.markAllRead Error]', err);
      return res.status(500).json({ success: false, message: 'Failed to mark all as read.' });
    }
  },

  markAsRead: async (req, res) => notificationController.markRead(req, res),
  markAllAsRead: async (req, res) => notificationController.markAllRead(req, res)
};

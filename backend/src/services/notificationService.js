import mongoose from 'mongoose';
import { Notification } from '../models/index.js';

function toValidObjectId(val) {
  return val && mongoose.Types.ObjectId.isValid(String(val)) ? String(val) : null;
}

export const notificationService = {
  /**
   * Create a new notification in MongoDB
   */
  createNotification: async ({
    userId = null,
    role = null,
    podId = null,
    type,
    title,
    message,
    link = null,
    metadata = null
  }) => {
    try {
      const doc = await Notification.create({
        userId: toValidObjectId(userId),
        role: role || null,
        podId: toValidObjectId(podId),
        type,
        title,
        message,
        link,
        isRead: false,
        metadataJson: metadata || null
      });
      return doc._id.toString();
    } catch (err) {
      console.error('[notificationService.createNotification Error]', err);
      return null;
    }
  },

  /**
   * Fetch notifications scoped to the requesting user
   */
  getNotifications: async ({ userId, role, podId = null, limit = 50 }) => {
    try {
      const validUserId = toValidObjectId(userId);
      const validPodId = toValidObjectId(podId);
      const orClauses = [{ userId: null, role: { $in: [role, 'ALL'] } }];
      if (validUserId) orClauses.push({ userId: validUserId });
      if (role === 'POD_LEAD' && validPodId) {
        orClauses.push({ podId: validPodId, role: 'POD_LEAD' });
      }

      const filter = { $or: orClauses };
      const limitVal = parseInt(limit, 10) || 50;

      const [docs, unreadCount] = await Promise.all([
        Notification.find(filter).sort({ createdAt: -1 }).limit(limitVal).lean(),
        Notification.countDocuments({ ...filter, isRead: false })
      ]);

      const notifications = docs.map((n) => ({
        id: n._id.toString(),
        user_id: n.userId ? n.userId.toString() : null,
        role: n.role || null,
        pod_id: n.podId ? n.podId.toString() : null,
        type: n.type,
        title: n.title,
        message: n.message,
        link: n.link || null,
        is_read: Boolean(n.isRead),
        metadata_json: n.metadataJson ? JSON.stringify(n.metadataJson) : null,
        created_at: n.createdAt
      }));

      return { notifications, unreadCount };
    } catch (err) {
      console.error('[notificationService.getNotifications Error]', err);
      return { notifications: [], unreadCount: 0 };
    }
  },

  /**
   * Mark a single notification as read
   */
  markAsRead: async (notificationId, userId, role) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(String(notificationId))) return false;
      const validUserId = toValidObjectId(userId);
      const orClauses = [{ userId: null }, { role }, { role: 'ALL' }];
      if (validUserId) orClauses.push({ userId: validUserId });

      await Notification.updateOne(
        { _id: notificationId, $or: orClauses },
        { $set: { isRead: true } }
      );
      return true;
    } catch (err) {
      console.error('[notificationService.markAsRead Error]', err);
      return false;
    }
  },

  /**
   * Mark all notifications as read for current user
   */
  markAllAsRead: async (userId, role, podId = null) => {
    try {
      const validUserId = toValidObjectId(userId);
      const validPodId = toValidObjectId(podId);
      const orClauses = [{ userId: null, role: { $in: [role, 'ALL'] } }];
      if (validUserId) orClauses.push({ userId: validUserId });
      if (role === 'POD_LEAD' && validPodId) {
        orClauses.push({ podId: validPodId, role: 'POD_LEAD' });
      }

      await Notification.updateMany({ $or: orClauses }, { $set: { isRead: true } });
      return true;
    } catch (err) {
      console.error('[notificationService.markAllAsRead Error]', err);
      return false;
    }
  }
};

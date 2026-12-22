import { query } from '../database/db.js';

export const notificationService = {
  /**
   * Create a new notification
   */
  createNotification: ({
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
      const res = query.run(`
        INSERT INTO notifications (user_id, role, pod_id, type, title, message, link, is_read, metadata_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `, [
        userId ? parseInt(userId, 10) : null,
        role || null,
        podId ? parseInt(podId, 10) : null,
        type,
        title,
        message,
        link,
        metadata ? (typeof metadata === 'object' ? JSON.stringify(metadata) : String(metadata)) : null
      ]);
      return res.lastInsertRowid;
    } catch (err) {
      console.error('[notificationService.createNotification Error]', err);
      return null;
    }
  },

  /**
   * Fetch notifications scoped to the requesting user
   */
  getNotifications: ({ userId, role, podId = null, limit = 50 }) => {
    try {
      let sql = `
        SELECT * FROM notifications
        WHERE (user_id = ?)
           OR (user_id IS NULL AND (role = ? OR role = 'ALL'))
      `;
      const params = [userId, role];

      if (role === 'POD_LEAD' && podId) {
        sql += ` OR (pod_id = ? AND role = 'POD_LEAD')`;
        params.push(podId);
      }

      sql += ` ORDER BY created_at DESC LIMIT ?`;
      params.push(parseInt(limit, 10) || 50);

      const notifications = query.all(sql, params);

      // Calculate unread count
      let countSql = `
        SELECT COUNT(*) as unread FROM notifications
        WHERE is_read = 0
          AND (
            (user_id = ?)
            OR (user_id IS NULL AND (role = ? OR role = 'ALL'))
      `;
      const countParams = [userId, role];

      if (role === 'POD_LEAD' && podId) {
        countSql += ` OR (pod_id = ? AND role = 'POD_LEAD')`;
        countParams.push(podId);
      }
      countSql += `)`;

      const unreadCount = query.get(countSql, countParams)?.unread || 0;

      return {
        notifications,
        unreadCount
      };
    } catch (err) {
      // Notifications table is optional; silently return empty state
      return { notifications: [], unreadCount: 0 };
    }
  },

  /**
   * Mark a single notification as read
   */
  markAsRead: (notificationId, userId, role) => {
    try {
      query.run(`
        UPDATE notifications 
        SET is_read = 1 
        WHERE id = ? 
          AND (user_id = ? OR user_id IS NULL OR role = ? OR role = 'ALL')
      `, [notificationId, userId, role]);
      return true;
    } catch (err) {
      console.error('[notificationService.markAsRead Error]', err);
      return false;
    }
  },

  /**
   * Mark all notifications as read for current user
   */
  markAllAsRead: (userId, role, podId = null) => {
    try {
      let sql = `
        UPDATE notifications 
        SET is_read = 1 
        WHERE (user_id = ?)
           OR (user_id IS NULL AND (role = ? OR role = 'ALL'))
      `;
      const params = [userId, role];
      if (role === 'POD_LEAD' && podId) {
        sql += ` OR (pod_id = ? AND role = 'POD_LEAD')`;
        params.push(podId);
      }
      query.run(sql, params);
      return true;
    } catch (err) {
      console.error('[notificationService.markAllAsRead Error]', err);
      return false;
    }
  }
};


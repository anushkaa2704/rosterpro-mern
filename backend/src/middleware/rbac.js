import mongoose from 'mongoose';
import { isMongoConnected } from '../config/mongodb.js';
import { AuditLog, PodMembership } from '../models/index.js';

/**
 * Role-Based Authorization Middleware
 */
export function authorizeRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required prior to permission verification.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Role '${req.user.role}' lacks permission for this resource. Required: [${allowedRoles.join(', ')}]`
      });
    }

    next();
  };
}

/**
 * Pod-Level Scoping Authorization Middleware
 */
export function authorizePodAccess(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  if (req.user.role === 'ADMIN') {
    return next();
  }

  const rawPodId = req.params.podId || req.query.podId || req.body.podId;
  const targetPodId = rawPodId !== undefined && rawPodId !== null && rawPodId !== '' ? String(rawPodId) : null;

  if (!targetPodId) {
    return res.status(400).json({
      success: false,
      message: 'Pod identifier missing from request context.'
    });
  }

  if (req.user.role === 'POD_LEAD') {
    const userPodId = req.user.podId !== undefined && req.user.podId !== null ? String(req.user.podId) : null;
    if (userPodId !== targetPodId) {
      return res.status(403).json({
        success: false,
        message: `Forbidden. You are assigned to Pod #${req.user.podId} and cannot access Pod #${targetPodId}.`
      });
    }
    return next();
  }

  return res.status(403).json({
    success: false,
    message: 'Employees do not have pod-level administration privileges.'
  });
}

/**
 * Resource-Level Ownership Authorization Middleware
 */
export function authorizeOwnResource(paramKey = 'userId') {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }

      if (req.user.role === 'ADMIN') {
        return next();
      }

      const rawUserId = req.params[paramKey] || req.query[paramKey] || req.body[paramKey];
      const targetUserId = rawUserId !== undefined && rawUserId !== null && rawUserId !== '' ? String(rawUserId) : null;

      if (!targetUserId) {
        return res.status(400).json({
          success: false,
          message: 'Target user identifier missing from request context.'
        });
      }

      if (String(req.user.id) === targetUserId) {
        return next();
      }

      if (req.user.role === 'POD_LEAD' && mongoose.Types.ObjectId.isValid(targetUserId)) {
        const membership = await PodMembership.findOne({ userId: targetUserId }).select('podId').lean();
        if (membership && String(membership.podId) === String(req.user.podId)) {
          return next();
        }
        return res.status(403).json({
          success: false,
          message: 'Forbidden. You can only access employees within your designated pod.'
        });
      }

      return res.status(403).json({
        success: false,
        message: "Forbidden. You do not have permission to access another employee's private records."
      });
    } catch (err) {
      console.error('[authorizeOwnResource Error]', err);
      return res.status(500).json({
        success: false,
        message: 'Authorization check failed.'
      });
    }
  };
}

/**
 * MongoDB Audit Logging Helper (writes exclusively to AuditLog collection)
 */
export async function logAuditEvent(
  userId,
  action,
  entityType = 'SYSTEM',
  entityId = null,
  details = '',
  previousValue = null,
  newValue = null,
  reason = null
) {
  try {
    if (!isMongoConnected()) return;

    let finalEntityType = entityType;
    let finalEntityId = entityId;
    let finalDetails = details;

    // Support flexible signature: (userId, action, details)
    if (arguments.length === 3 && typeof entityType === 'string') {
      finalDetails = entityType;
      finalEntityType = 'SYSTEM';
      finalEntityId = null;
    } else if (typeof entityId === 'string' && !details) {
      finalDetails = entityId;
      finalEntityId = null;
    }

    const serializedDetails =
      typeof finalDetails === 'object' ? JSON.stringify(finalDetails) : finalDetails || '';
    const serializedPrev = previousValue
      ? typeof previousValue === 'object'
        ? JSON.stringify(previousValue)
        : String(previousValue)
      : null;
    const serializedNew = newValue
      ? typeof newValue === 'object'
        ? JSON.stringify(newValue)
        : String(newValue)
      : null;

    await AuditLog.create({
      userId: userId && mongoose.Types.ObjectId.isValid(String(userId)) ? userId : null,
      action,
      entityType: finalEntityType || 'SYSTEM',
      entityId: finalEntityId !== null && finalEntityId !== undefined ? String(finalEntityId) : null,
      details: serializedDetails,
      previousValue: serializedPrev,
      newValue: serializedNew,
      reason: reason || null
    });
  } catch (err) {
    console.warn('[AuditLog Warning]', err.message);
  }
}

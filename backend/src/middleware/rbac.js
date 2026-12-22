import { query } from '../database/db.js';

/**
 * Role-Based Authorization Middleware
 * Verifies that the authenticated user possesses one of the allowed roles
 * @param {string[]} allowedRoles - Array of allowed role names (e.g. ['ADMIN', 'POD_LEAD'])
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
 * Prevents Pod Leads from accessing or modifying another pod's private data
 */
export function authorizePodAccess(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  // Admins have organization-wide access to all pods
  if (req.user.role === 'ADMIN') {
    return next();
  }

  // Determine target pod ID from params, query, or body
  const targetPodId = parseInt(req.params.podId || req.query.podId || req.body.podId, 10);

  if (!targetPodId) {
    return res.status(400).json({
      success: false,
      message: 'Pod identifier missing from request context.'
    });
  }

  // For Pod Leads, server verifies their actual assigned pod
  if (req.user.role === 'POD_LEAD') {
    if (req.user.podId !== targetPodId) {
      return res.status(403).json({
        success: false,
        message: `Forbidden. You are assigned to Pod #${req.user.podId} and cannot access Pod #${targetPodId}.`
      });
    }
    return next();
  }

  // Employees cannot access pod administrative endpoints
  return res.status(403).json({
    success: false,
    message: 'Employees do not have pod-level administration privileges.'
  });
}

/**
 * Resource-Level Ownership Authorization Middleware
 * Ensures Employees can only view/modify their own personal data,
 * while Pod Leads can access their pod members, and Admins can access anyone.
 */
export function authorizeOwnResource(paramKey = 'userId') {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    // Admins have organization-wide access
    if (req.user.role === 'ADMIN') {
      return next();
    }

    const targetUserId = parseInt(req.params[paramKey] || req.query[paramKey] || req.body[paramKey], 10);

    if (!targetUserId) {
      return res.status(400).json({
        success: false,
        message: 'Target user identifier missing from request context.'
      });
    }

    // If target is the user themselves, allow
    if (req.user.id === targetUserId) {
      return next();
    }

    // If Pod Lead, verify target user belongs to their assigned pod
    if (req.user.role === 'POD_LEAD') {
      const membership = query.get(`
        SELECT pod_id FROM pod_memberships WHERE user_id = ?
      `, [targetUserId]);

      if (membership && membership.pod_id === req.user.podId) {
        return next();
      }

      return res.status(403).json({
        success: false,
        message: 'Forbidden. You can only access employees within your designated pod.'
      });
    }

    // Standard employee attempting to access another user's record
    return res.status(403).json({
      success: false,
      message: 'Forbidden. You do not have permission to access another employee\'s private records.'
    });
  };
}

/**
 * Audit Logging Helper
 */
export function logAuditEvent(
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
    let finalEntityType = entityType;
    let finalEntityId = entityId;
    let finalDetails = details;
    let finalPrev = previousValue;
    let finalNew = newValue;
    let finalReason = reason;

    // Support flexible signature: (userId, action, details)
    if (arguments.length === 3 && typeof entityType === 'string') {
      finalDetails = entityType;
      finalEntityType = 'SYSTEM';
      finalEntityId = null;
    } else if (typeof entityId === 'string' && !details) {
      finalDetails = entityId;
      finalEntityId = null;
    }

    query.run(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, previous_value, new_value, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      userId || null,
      action,
      finalEntityType || 'SYSTEM',
      finalEntityId ? parseInt(finalEntityId, 10) : null,
      typeof finalDetails === 'object' ? JSON.stringify(finalDetails) : (finalDetails || ''),
      finalPrev ? (typeof finalPrev === 'object' ? JSON.stringify(finalPrev) : String(finalPrev)) : null,
      finalNew ? (typeof finalNew === 'object' ? JSON.stringify(finalNew) : String(finalNew)) : null,
      finalReason || null
    ]);
  } catch (err) {
    // Audit logs table is optional; silently ignore if table is dropped
  }
}


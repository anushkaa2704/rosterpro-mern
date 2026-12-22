import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { query } from '../database/db.js';

/**
 * Reusable Authentication Middleware
 * Validates JWT Bearer Token, verifies active status, and binds verified user context
 */
export function authenticateUser(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. No authorization token provided.'
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, config.jwtSecret);

    // Fetch user from database to ensure fresh state, active status and server-verified role
    const user = query.get(`
      SELECT 
        u.id, 
        u.name, 
        u.email, 
        u.is_active, 
        r.name AS role,
        COALESCE(pm.pod_id, p_lead.id) AS pod_id,
        COALESCE(pm.is_lead, CASE WHEN p_lead.id IS NOT NULL THEN 1 ELSE 0 END) AS is_lead
      FROM users u
      JOIN roles r ON u.role_id = r.id
      LEFT JOIN pod_memberships pm ON u.id = pm.user_id
      LEFT JOIN pods p_lead ON u.id = p_lead.lead_id
      WHERE u.id = ?
    `, [decoded.userId]);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid session. User account no longer exists.'
      });
    }

    const isDeactivated = user.is_active === 0 || user.is_active === false || user.is_active === '0';
    if (isDeactivated) {
      return res.status(403).json({
        success: false,
        message: 'Account deactivated. Please contact your organization administrator.'
      });
    }

    // Attach verified server-side identity to request
    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      podId: user.pod_id || null,
      isLead: Boolean(user.is_lead)
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please log in again.'
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid authorization token.'
    });
  }
}


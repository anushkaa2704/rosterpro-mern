import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { isMongoConnected } from '../config/mongodb.js';
import {
  User,
  USER_ROLES,
  Pod,
  PodMembership,
  EmployeeAssignment
} from '../models/index.js';
import { logAuditEvent } from '../middleware/rbac.js';

const DEMO_EMAIL_BY_ROLE = {
  ADMIN: 'admin@rosterpro.com',
  POD_LEAD: 'priya.lead@rosterpro.com',
  EMPLOYEE: 'rohan.mehta@rosterpro.com'
};

function ensureMongoReady(res) {
  if (!isMongoConnected()) {
    res.status(503).json({
      success: false,
      message: 'MongoDB is not connected. Configure MONGODB_URI in backend/.env and restart the server.'
    });
    return false;
  }
  return true;
}

/**
 * Resolve pod details from PodMembership and Pod models.
 */
async function resolvePodDetails(userDoc) {
  let podId = userDoc.podId ? userDoc.podId.toString() : null;
  let podName = null;
  let podCode = null;
  let isLead = Boolean(userDoc.isLead);

  const membership = await PodMembership.findOne({ userId: userDoc._id }).lean();
  if (membership) {
    podId = membership.podId ? membership.podId.toString() : podId;
    isLead = Boolean(membership.isLead);
  }

  let pod = null;
  if (podId) {
    pod = await Pod.findById(podId).select('name code').lean();
  } else {
    pod = await Pod.findOne({ leadId: userDoc._id }).select('name code').lean();
    if (pod) {
      podId = pod._id.toString();
      isLead = true;
    }
  }
  if (pod) {
    podName = pod.name || null;
    podCode = pod.code || null;
  }

  return { podId, podName, podCode, isLead };
}

async function resolveUserAssignments(userId) {
  const docs = await EmployeeAssignment.find({ userId })
    .populate('brandId', 'name code operatingCalendar')
    .populate('processId', 'name code')
    .lean();

  return docs.map((ea) => ({
    id: ea._id.toString(),
    brand_name: ea.brandId?.name || null,
    brand_code: ea.brandId?.code || null,
    operating_calendar: ea.brandId?.operatingCalendar || null,
    process_name: ea.processId?.name || null,
    process_code: ea.processId?.code || null,
    assignment_type: ea.assignmentType,
    is_primary: ea.isPrimary
  }));
}

export const authController = {
  /**
   * Universal Login Endpoint (strict bcrypt comparison, no hardcoded fallbacks)
   */
  login: async (req, res) => {
    try {
      if (!ensureMongoReady(res)) return;

      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Both email and password are required.'
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials. User with this email does not exist.'
        });
      }

      const isDeactivated = user.isActive === false || user.status === 'INACTIVE';
      if (isDeactivated) {
        return res.status(403).json({
          success: false,
          message: 'Account is deactivated. Please contact your organization administrator.'
        });
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials. Incorrect password.'
        });
      }

      const userId = user._id.toString();
      const { podId, podName, isLead } = await resolvePodDetails(user);

      // Generate JWT
      const token = jwt.sign(
        { userId, role: user.role },
        config.jwtSecret,
        { expiresIn: config.jwtExpiresIn }
      );

      // Update user last active timestamp in MongoDB
      try {
        await User.updateOne({ _id: user._id }, { $set: { updatedAt: new Date() } });
      } catch (err) {
        console.warn('[Auth Warning] Could not update user last active timestamp:', err.message);
      }

      // Log successful login audit event
      await logAuditEvent(userId, 'LOGIN_SUCCESS', 'AUTH', userId, `User ${user.email} (${user.role}) logged in successfully`);

      return res.json({
        success: true,
        message: 'Login successful.',
        token,
        user: {
          id: userId,
          name: user.name,
          email: user.email,
          role: user.role,
          podId,
          podName,
          isLead
        }
      });
    } catch (error) {
      console.error('[Auth Error]', error);
      return res.status(500).json({
        success: false,
        message: 'Internal authentication error.'
      });
    }
  },

  /**
   * Get Current Authenticated User Profile
   */
  getMe: async (req, res) => {
    try {
      if (!ensureMongoReady(res)) return;

      const user = await User.findById(req.user.id).lean();
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User account not found.'
        });
      }

      const { podId, podName, podCode, isLead } = await resolvePodDetails(user);
      const assignments = await resolveUserAssignments(user._id);

      return res.json({
        success: true,
        user: {
          id: user._id.toString(),
          employeeId: user.employeeId || null,
          name: user.name,
          email: user.email,
          phone: user.phone || null,
          status: user.status,
          is_active: Boolean(user.isActive),
          created_at: user.createdAt,
          role: user.role,
          pod_id: podId,
          pod_name: podName,
          pod_code: podCode,
          is_lead: isLead,
          isLead,
          assignments
        }
      });
    } catch (error) {
      console.error('[GetMe Error]', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve user profile.'
      });
    }
  },

  /**
   * Logout Endpoint
   */
  logout: async (req, res) => {
    if (req.user) {
      await logAuditEvent(req.user.id, 'LOGOUT', 'AUTH', req.user.id, `User ${req.user.email} logged out`);
    }
    return res.json({
      success: true,
      message: 'Logged out successfully.'
    });
  },

  /**
   * 1-Click Demo Persona Switcher Login
   * Intelligently selects active user for the given role
   */
  demoLogin: async (req, res) => {
    try {
      if (!ensureMongoReady(res)) return;

      const { role } = req.body; // 'ADMIN', 'POD_LEAD', 'EMPLOYEE'
      if (!USER_ROLES.includes(role)) {
        return res.status(400).json({
          success: false,
          message: `Invalid role '${role}'. Expected one of: ${USER_ROLES.join(', ')}.`
        });
      }

      const preferredEmail = DEMO_EMAIL_BY_ROLE[role];
      let targetUser = await User.findOne({ role, email: preferredEmail }).lean();

      if (!targetUser) {
        targetUser = await User.findOne({ role, isActive: true, status: { $ne: 'INACTIVE' } })
          .sort({ createdAt: 1 })
          .lean();
      }

      if (!targetUser) {
        return res.status(404).json({
          success: false,
          message: `No ${role === 'POD_LEAD' ? 'Pod Lead' : role === 'ADMIN' ? 'Admin' : 'Specialist'} account found yet. Seed the database or create one first!`
        });
      }

      const userId = targetUser._id.toString();
      const { podId } = await resolvePodDetails(targetUser);

      const token = jwt.sign(
        { userId, role: targetUser.role },
        config.jwtSecret,
        { expiresIn: config.jwtExpiresIn }
      );

      await logAuditEvent(
        userId,
        'DEMO_LOGIN',
        'AUTH',
        userId,
        `Demo login succeeded for ${targetUser.email} (${targetUser.role})`
      );

      return res.json({
        success: true,
        message: 'Demo login successful.',
        token,
        user: {
          id: userId,
          name: targetUser.name,
          email: targetUser.email,
          role: targetUser.role,
          podId
        }
      });
    } catch (error) {
      console.error('[DemoLogin Error]', error);
      return res.status(500).json({ success: false, message: 'Demo switch failed.' });
    }
  }
};


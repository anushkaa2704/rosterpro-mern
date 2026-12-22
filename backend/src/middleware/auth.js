import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { config } from '../config/index.js';
import { isMongoConnected } from '../config/mongodb.js';
import { User, Pod, PodMembership } from '../models/index.js';

/**
 * Resolve pod context from PodMembership and Pod models.
 */
async function resolveUserPodContext(userDoc) {
  let podId = userDoc.podId ? userDoc.podId.toString() : null;
  let isLead = Boolean(userDoc.isLead);

  const membership = await PodMembership.findOne({ userId: userDoc._id }).lean();
  if (membership) {
    podId = membership.podId ? membership.podId.toString() : podId;
    isLead = Boolean(membership.isLead);
  }

  if (!podId) {
    const ledPod = await Pod.findOne({ leadId: userDoc._id }).select('_id').lean();
    if (ledPod) {
      podId = ledPod._id.toString();
      isLead = true;
    }
  }

  return { podId, isLead };
}

/**
 * Reusable Authentication Middleware
 * Validates JWT Bearer Token, verifies active status in MongoDB, and binds verified user context
 */
export async function authenticateUser(req, res, next) {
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

    if (!isMongoConnected()) {
      return res.status(503).json({
        success: false,
        message: 'MongoDB is not connected. Configure MONGODB_URI in backend/.env and restart the server.'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(decoded.userId)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid session. Please log in again.'
      });
    }

    // Fetch user from MongoDB to ensure fresh state, active status and server-verified role
    const user = await User.findById(decoded.userId).lean();

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid session. User account no longer exists.'
      });
    }

    const isDeactivated = user.isActive === false || user.status === 'INACTIVE';
    if (isDeactivated) {
      return res.status(403).json({
        success: false,
        message: 'Account deactivated. Please contact your organization administrator.'
      });
    }

    const { podId, isLead } = await resolveUserPodContext(user);

    // Attach verified server-side identity to request
    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      podId,
      isLead
    };

    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please log in again.'
      });
    }
    if (error.name === 'JsonWebTokenError' || error.name === 'NotBeforeError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid authorization token.'
      });
    }
    console.error('[Auth Middleware Error]', error);
    return res.status(500).json({
      success: false,
      message: 'Authentication verification failed.'
    });
  }
}


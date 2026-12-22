import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { authController } from '../controllers/authController.js';
import { authenticateUser } from '../middleware/auth.js';

const router = Router();

router.post('/login', authController.login);
router.post('/demo-login', (req, res, next) => {
  if (!(process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEMO_LOGIN !== 'false')) {
    return res.status(403).json({
      success: false,
      message: 'Demo login is disabled.'
    });
  }
  return next();
}, authController.demoLogin);
router.get('/me', authenticateUser, authController.getMe);
router.post('/logout', async (req, res) => {
  // Graceful logout even if token is missing, expired, invalid, or MongoDB is offline
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, config.jwtSecret);
      req.user = { id: decoded.userId, role: decoded.role, email: decoded.email || decoded.userId };
    } catch {
      // Ignore expired/invalid token on logout
    }
  }
  return authController.logout(req, res);
});

export default router;


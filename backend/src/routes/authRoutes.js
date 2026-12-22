import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authenticateUser } from '../middleware/auth.js';

const router = Router();

router.post('/login', authController.login);
router.post('/demo-login', authController.demoLogin);
router.get('/me', authenticateUser, authController.getMe);
router.post('/logout', (req, res, next) => {
  // Graceful logout even if token expired
  if (req.headers.authorization) {
    try {
      return authenticateUser(req, res, () => authController.logout(req, res));
    } catch (e) {
      // ignore
    }
  }
  return res.json({ success: true, message: 'Logged out successfully.' });
});

export default router;


const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const authenticate = require('../../middleware/authenticate');
const controller = require('./users.controller');
const config = require('../../config');

const twoFactorSetupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skip: () => config.env === 'test',
  keyGenerator: (req) => req.user?.userId || req.ip,
  handler: (req, res) => {
    res.status(429).json({
      error: 'RATE_LIMITED',
      message: 'Too many 2FA attempts. Please try again in 15 minutes.',
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/me', authenticate, controller.getProfile);
router.get('/me/usage', authenticate, controller.getUsage);
router.patch('/me', authenticate, controller.updateProfile);
router.post('/me/password', authenticate, controller.changePassword);
router.delete('/me', authenticate, controller.deleteAccount);

// 2FA (rate limited)
router.post('/me/2fa/setup', authenticate, twoFactorSetupLimiter, controller.setup2FA);
router.post('/me/2fa/verify', authenticate, twoFactorSetupLimiter, controller.verify2FASetup);
router.post('/me/2fa/disable', authenticate, twoFactorSetupLimiter, controller.disable2FA);

// Sessions
router.get('/me/sessions', authenticate, controller.getSessions);
router.delete('/me/sessions', authenticate, controller.revokeAllSessions);
router.delete('/me/sessions/:id', authenticate, controller.revokeSession);

// Notification preferences
router.patch('/me/notifications', authenticate, controller.updateNotificationPreferences);

module.exports = router;

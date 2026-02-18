const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./users.controller');

router.get('/me', authenticate, controller.getProfile);
router.get('/me/usage', authenticate, controller.getUsage);
router.patch('/me', authenticate, controller.updateProfile);
router.post('/me/password', authenticate, controller.changePassword);
router.delete('/me', authenticate, controller.deleteAccount);

// 2FA
router.post('/me/2fa/setup', authenticate, controller.setup2FA);
router.post('/me/2fa/verify', authenticate, controller.verify2FASetup);
router.post('/me/2fa/disable', authenticate, controller.disable2FA);

// Sessions
router.get('/me/sessions', authenticate, controller.getSessions);
router.delete('/me/sessions', authenticate, controller.revokeAllSessions);
router.delete('/me/sessions/:id', authenticate, controller.revokeSession);

// Notification preferences
router.patch('/me/notifications', authenticate, controller.updateNotificationPreferences);

module.exports = router;

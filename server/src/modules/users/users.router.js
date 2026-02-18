const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./users.controller');

router.get('/me', authenticate, controller.getProfile);
router.get('/me/usage', authenticate, controller.getUsage);
router.patch('/me', authenticate, controller.updateProfile);
router.post('/me/password', authenticate, controller.changePassword);
router.delete('/me', authenticate, controller.deleteAccount);

module.exports = router;

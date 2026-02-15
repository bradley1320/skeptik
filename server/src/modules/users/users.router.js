const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./users.controller');

router.get('/me', authenticate, controller.getProfile);
router.patch('/me', authenticate, controller.updateProfile);
router.delete('/me', authenticate, controller.deleteAccount);

module.exports = router;

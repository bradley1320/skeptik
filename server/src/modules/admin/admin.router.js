const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const adminAuth = require('../../middleware/adminAuth');
const controller = require('./admin.controller');

const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/grant-pro', adminLimiter, adminAuth, controller.grantPro);
router.post('/revoke-pro', adminLimiter, adminAuth, controller.revokePro);

module.exports = router;

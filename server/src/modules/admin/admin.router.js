const router = require('express').Router();
const adminAuth = require('../../middleware/adminAuth');
const controller = require('./admin.controller');

router.post('/grant-pro', adminAuth, controller.grantPro);
router.post('/revoke-pro', adminAuth, controller.revokePro);

module.exports = router;

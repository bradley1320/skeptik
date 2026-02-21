const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const requireVerified = require('../../middleware/requireVerified');
const { scanRateLimiter } = require('../../middleware/rateLimiter');
const controller = require('./scanner.controller');

const limiter = scanRateLimiter();

router.post('/', authenticate, requireVerified, limiter, controller.scanAnonymous);
router.post('/pro', authenticate, requireVerified, limiter, controller.scanPro);

module.exports = router;

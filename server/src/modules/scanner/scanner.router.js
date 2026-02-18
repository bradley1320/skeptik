const router = require('express').Router();
const { optionalAuth } = require('../../middleware/optionalAuth');
const authenticate = require('../../middleware/authenticate');
const { scanRateLimiter } = require('../../middleware/rateLimiter');
const controller = require('./scanner.controller');

const limiter = scanRateLimiter();

router.post('/', optionalAuth, limiter, controller.scanAnonymous);
router.post('/pro', authenticate, limiter, controller.scanPro);

module.exports = router;

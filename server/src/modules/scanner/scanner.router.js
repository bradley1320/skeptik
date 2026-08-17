const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const authenticate = require('../../middleware/authenticate');
const requireVerified = require('../../middleware/requireVerified');
const { scanRateLimiter } = require('../../middleware/rateLimiter');
const controller = require('./scanner.controller');

const limiter = scanRateLimiter();

// The daily cap is a check-then-write against the scans table, so concurrent requests all read
// the same pre-limit count and slip past it. This bounds the burst; scanning is the only
// CPU-bound endpoint we have, and analyzeText runs synchronously on the single Node thread.
const burstLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.user.userId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'TOO_MANY_REQUESTS', message: 'Too many scans at once. Wait a moment and try again.' },
});

router.post('/', authenticate, requireVerified, burstLimiter, limiter, controller.scanAnonymous);

module.exports = router;

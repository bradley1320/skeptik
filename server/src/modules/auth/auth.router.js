const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const AuthService = require('./auth.service');
const makeController = require('./auth.controller');
const authenticate = require('../../middleware/authenticate');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window
  keyGenerator: (req) => req.ip,
  handler: (req, res) => {
    res.status(429).json({
      error: 'RATE_LIMITED',
      message: 'Too many attempts. Please try again in 15 minutes.',
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
});

function createAuthRouter(prisma) {
  const router = Router();
  const authService = new AuthService(prisma);
  const controller = makeController(authService);

  router.post('/register', authLimiter, controller.register);
  router.post('/login', authLimiter, controller.login);
  router.post('/refresh', authLimiter, controller.refresh);
  router.post('/logout', authenticate, controller.logout);

  return router;
}

module.exports = createAuthRouter;

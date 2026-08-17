const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const AuthService = require('./auth.service');
const makeController = require('./auth.controller');
const authenticate = require('../../middleware/authenticate');
const config = require('../../config');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window
  skip: () => config.env === 'test',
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
  router.post('/google', authLimiter, controller.googleLogin);
  const twoFactorLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5, // Stricter: only 5 attempts per 15 min
    skip: () => config.env === 'test',
    keyGenerator: (req) => req.ip,
    handler: (req, res) => {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many 2FA attempts. Please try again in 15 minutes.',
      });
    },
    standardHeaders: true,
    legacyHeaders: false,
  });
  router.post('/verify-2fa', twoFactorLimiter, controller.verify2FA);
  router.post('/refresh', authLimiter, controller.refresh);
  router.post('/logout', authenticate, controller.logout);
  router.get('/verify-email', controller.verifyEmail);
  router.post('/forgot-password', authLimiter, controller.forgotPassword);
  router.post('/reset-password', authLimiter, controller.resetPassword);

  const resendLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyGenerator: (req) => req.user?.userId || req.ip,
    handler: (req, res) => {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many attempts. Please try again later.',
      });
    },
    standardHeaders: true,
    legacyHeaders: false,
  });
  router.post('/resend-verification', authenticate, resendLimiter, controller.resendVerification);
  // Keyed on IP, since a caller who cannot log in has no user id.
  router.post('/resend-verification-public', resendLimiter, controller.resendVerificationPublic);

  return router;
}

module.exports = createAuthRouter;

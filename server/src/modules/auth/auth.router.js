const { Router } = require('express');
const AuthService = require('./auth.service');
const makeController = require('./auth.controller');
const authenticate = require('../../middleware/authenticate');
const { createAuthLimiters } = require('./auth.limiters');

// Module scope, so the counters are stable for the life of the process rather than resetting
// whenever a router is constructed. See auth.limiters.js for why these are split the way they are.
const limiters = createAuthLimiters();

function createAuthRouter(prisma) {
  const router = Router();
  const authService = new AuthService(prisma);
  const controller = makeController(authService);

  router.post('/register', limiters.register, controller.register);

  // One bucket across both credential routes: alternating between them must not double the
  // number of guesses an attacker gets.
  router.post('/login', limiters.credentials, controller.login);
  router.post('/google', limiters.credentials, controller.googleLogin);

  router.post('/verify-2fa', limiters.twoFactor, controller.verify2FA);
  router.post('/refresh', limiters.refresh, controller.refresh);
  router.post('/logout', authenticate, controller.logout);
  router.get('/verify-email', controller.verifyEmail);

  router.post('/forgot-password', limiters.passwordReset, controller.forgotPassword);
  router.post('/reset-password', limiters.passwordReset, controller.resetPassword);

  router.post('/resend-verification', authenticate, limiters.resend, controller.resendVerification);
  // Keyed on IP, since a caller who cannot log in has no user id.
  router.post('/resend-verification-public', limiters.resend, controller.resendVerificationPublic);

  return router;
}

module.exports = createAuthRouter;

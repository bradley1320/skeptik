const { Router } = require('express');
const AuthService = require('./auth.service');
const makeController = require('./auth.controller');
const authenticate = require('../../middleware/authenticate');

function createAuthRouter(prisma) {
  const router = Router();
  const authService = new AuthService(prisma);
  const controller = makeController(authService);

  router.post('/register', controller.register);
  router.post('/login', controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', authenticate, controller.logout);

  return router;
}

module.exports = createAuthRouter;

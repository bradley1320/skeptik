const router = require('express').Router();
const { optionalAuth } = require('../../middleware/optionalAuth');
const authenticate = require('../../middleware/authenticate');
const { scanRateLimiter } = require('../../middleware/rateLimiter');
const controller = require('./scanner.controller');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const limiter = scanRateLimiter(prisma);

router.post('/', optionalAuth, limiter, controller.scanAnonymous);
router.post('/pro', authenticate, limiter, controller.scanPro);

module.exports = router;

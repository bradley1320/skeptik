const router = require('express').Router();
const { optionalAuth } = require('../../middleware/optionalAuth');
const authenticate = require('../../middleware/authenticate');
const controller = require('./scanner.controller');

router.post('/', optionalAuth, controller.scanAnonymous);
router.post('/pro', authenticate, controller.scanPro);

module.exports = router;

const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./scanner.controller');

router.get('/', authenticate, controller.getScanHistory);
router.get('/:id', authenticate, controller.getScanById);

module.exports = router;

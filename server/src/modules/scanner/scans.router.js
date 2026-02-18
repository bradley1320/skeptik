const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./scanner.controller');

router.get('/', authenticate, controller.getScanHistory);
router.get('/:id', authenticate, controller.getScanById);
router.post('/:id/share', authenticate, controller.shareScan);
router.delete('/:id/share', authenticate, controller.unshareScan);

module.exports = router;

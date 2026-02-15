const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./payments.controller');

router.post('/checkout', authenticate, controller.createCheckout);
router.post('/portal', authenticate, controller.createPortal);

module.exports = router;

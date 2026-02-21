const express = require('express');
const router = express.Router();
const { PaymentsService } = require('./payments.service');

router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  const prisma = req.app.get('prisma');
  const service = new PaymentsService(prisma);
  const sig = req.headers['stripe-signature'];

  try {
    await service.handleWebhook(req.body, sig);
    res.json({ received: true });
  } catch (err) {
    console.error('Webhook error:', err.message);
    res.status(400).json({ error: 'Webhook processing failed' });
  }
});

module.exports = router;

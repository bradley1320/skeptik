const { success, error } = require('../../utils/responses');
const { PaymentsService } = require('./payments.service');

let paymentsService;

function getService(prisma) {
  if (!paymentsService) {
    paymentsService = new PaymentsService(prisma);
  }
  return paymentsService;
}

async function createCheckout(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    const url = await service.createCheckoutSession(req.user.userId);
    return success(res, { url });
  } catch (err) {
    next(err);
  }
}

async function createPortal(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    const url = await service.createPortalSession(req.user.userId);
    return success(res, { url });
  } catch (err) {
    next(err);
  }
}

module.exports = { createCheckout, createPortal };

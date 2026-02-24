const { success, error } = require('../../utils/responses');
const { AdminService } = require('./admin.service');

let adminService;

function getService(prisma) {
  if (!adminService) {
    adminService = new AdminService(prisma);
  }
  return adminService;
}

async function grantPro(req, res, next) {
  try {
    // Defense-in-depth: verify admin key is present even though adminAuth middleware checks it
    if (!req.headers['x-admin-key']) {
      return error(res, 'FORBIDDEN', 'Admin privileges required', 403);
    }

    const { email, days } = req.body;

    if (!email || typeof email !== 'string') {
      return error(res, 'VALIDATION_ERROR', 'Email is required');
    }

    const parsedDays = days !== undefined ? Number(days) : 30;
    if (!Number.isInteger(parsedDays) || parsedDays < 1) {
      return error(res, 'VALIDATION_ERROR', 'Days must be a positive integer');
    }

    const service = getService(req.app.get('prisma'));
    const result = await service.grantPro(email.trim().toLowerCase(), parsedDays);

    if (result.error === 'NOT_FOUND') {
      return error(res, 'NOT_FOUND', result.message, 404);
    }
    if (result.error === 'CONFLICT') {
      return error(res, 'CONFLICT', result.message, 409);
    }

    return success(res, result.data);
  } catch (err) {
    next(err);
  }
}

async function revokePro(req, res, next) {
  try {
    // Defense-in-depth: verify admin key is present even though adminAuth middleware checks it
    if (!req.headers['x-admin-key']) {
      return error(res, 'FORBIDDEN', 'Admin privileges required', 403);
    }

    const { email } = req.body;

    if (!email || typeof email !== 'string') {
      return error(res, 'VALIDATION_ERROR', 'Email is required');
    }

    const service = getService(req.app.get('prisma'));
    const result = await service.revokePro(email.trim().toLowerCase());

    if (result.error === 'NOT_FOUND') {
      return error(res, 'NOT_FOUND', result.message, 404);
    }
    if (result.error === 'CONFLICT') {
      return error(res, 'CONFLICT', result.message, 409);
    }

    return success(res, result.data);
  } catch (err) {
    next(err);
  }
}

module.exports = { grantPro, revokePro };

const crypto = require('crypto');
const { error } = require('../utils/responses');

function adminAuth(req, res, next) {
  const key = req.headers['x-admin-key'];
  const secret = process.env.ADMIN_SECRET;

  if (!key || !secret) {
    return error(res, 'UNAUTHORIZED', 'Authentication required', 401);
  }

  const keyBuf = Buffer.from(key);
  const secretBuf = Buffer.from(secret);
  if (keyBuf.length !== secretBuf.length || !crypto.timingSafeEqual(keyBuf, secretBuf)) {
    return error(res, 'FORBIDDEN', 'Invalid admin key', 403);
  }

  next();
}

module.exports = adminAuth;

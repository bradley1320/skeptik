const jwt = require('jsonwebtoken');
const config = require('../config');
const { error } = require('../utils/responses');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return error(res, 'UNAUTHORIZED', 'Authentication required', 401);
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.jwt.accessSecret, { algorithms: ['HS256'] });

    // Reject 2FA temp tokens — they carry a `purpose` claim that access tokens never have
    if (decoded.purpose) {
      return error(res, 'UNAUTHORIZED', 'Authentication required', 401);
    }

    req.user = { userId: decoded.userId, email: decoded.email, tier: decoded.tier };
    next();
  } catch {
    return error(res, 'UNAUTHORIZED', 'Authentication required', 401);
  }
}

module.exports = authenticate;

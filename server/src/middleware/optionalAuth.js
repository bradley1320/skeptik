const jwt = require('jsonwebtoken');
const config = require('../config');

function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.jwt.accessSecret, { algorithms: ['HS256'] });
    req.user = { userId: decoded.userId, email: decoded.email, tier: decoded.tier };
  } catch {
    req.user = null;
  }

  next();
}

module.exports = { optionalAuth };

const { error } = require('../utils/responses');

function adminAuth(req, res, next) {
  const key = req.headers['x-admin-key'];

  if (!key) {
    return error(res, 'UNAUTHORIZED', 'Authentication required', 401);
  }

  if (key !== process.env.ADMIN_SECRET) {
    return error(res, 'FORBIDDEN', 'Invalid admin key', 403);
  }

  next();
}

module.exports = adminAuth;

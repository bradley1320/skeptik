const { error } = require('../utils/responses');

async function requireVerified(req, res, next) {
  const prisma = req.app.get('prisma');
  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    select: { emailVerified: true },
  });

  if (!user || !user.emailVerified) {
    return error(res, 'EMAIL_NOT_VERIFIED', 'Please verify your email before scanning.', 403);
  }

  next();
}

module.exports = requireVerified;

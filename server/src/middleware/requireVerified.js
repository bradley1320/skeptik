const { error } = require('../utils/responses');

async function requireVerified(req, res, next) {
  // Express 4 does not catch rejections from async middleware, so an unguarded await here
  // turns a pool timeout or DB restart into an unhandled rejection that kills the process.
  try {
    const prisma = req.app.get('prisma');
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { emailVerified: true },
    });

    if (!user || !user.emailVerified) {
      return error(res, 'EMAIL_NOT_VERIFIED', 'Please verify your email before scanning.', 403);
    }

    next();
  } catch (err) {
    next(err);
  }
}

module.exports = requireVerified;

// Exported so the usage endpoint reports the same number this middleware enforces.
const DAILY_SCAN_LIMIT = 25;

function scanRateLimiter() {
  return async (req, res, next) => {
    const prisma = req.app.get('prisma');

    // UTC explicitly, because the message below promises UTC. setHours() agreed with that only
    // as long as the process happened to run in UTC, which is a platform default, not a decision.
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    try {
      const count = await prisma.scan.count({
        where: {
          userId: req.user.userId,
          createdAt: { gte: startOfDay },
          verdict: { not: 'INCONCLUSIVE' },
        },
      });

      if (count >= DAILY_SCAN_LIMIT) {
        return res.status(429).json({
          error: 'DAILY_LIMIT_REACHED',
          message: `You've used your ${DAILY_SCAN_LIMIT} scans for today. Limits reset at midnight UTC.`,
        });
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { scanRateLimiter, DAILY_SCAN_LIMIT };

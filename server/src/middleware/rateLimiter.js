const DAILY_SCAN_LIMIT = 25;

function scanRateLimiter() {
  return async (req, res, next) => {
    const prisma = req.app.get('prisma');

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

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

module.exports = { scanRateLimiter };

const rateLimit = require('express-rate-limit');

function createAnonymousLimiter() {
  return rateLimit({
    windowMs: 24 * 60 * 60 * 1000, // 1 day
    max: 3,
    keyGenerator: (req) => req.ip,
    handler: (req, res) => {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Anonymous users are limited to 3 scans per day. Create a free account for more.',
      });
    },
    standardHeaders: true,
    legacyHeaders: false,
  });
}

function freeTierLimiter() {
  return async (req, res, next) => {
    if (!req.user || req.user.tier === 'PRO') return next();

    const prisma = req.app.get('prisma');
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    try {
      const count = await prisma.scan.count({
        where: {
          userId: req.user.userId,
          createdAt: { gte: startOfMonth },
          verdict: { not: 'INCONCLUSIVE' },
        },
      });

      if (count >= 5) {
        return res.status(429).json({
          error: 'MONTHLY_LIMIT_REACHED',
          message: "You've used all 5 free scans this month. Upgrade to Pro for unlimited scans.",
          upgradeUrl: '/pricing',
        });
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

function scanRateLimiter() {
  const anonLimiter = createAnonymousLimiter();
  const freeLimit = freeTierLimiter();
  return (req, res, next) => {
    if (!req.user) {
      return anonLimiter(req, res, next);
    }
    if (req.user.tier === 'PRO') {
      return next();
    }
    return freeLimit(req, res, next);
  };
}

module.exports = { createAnonymousLimiter, freeTierLimiter, scanRateLimiter };

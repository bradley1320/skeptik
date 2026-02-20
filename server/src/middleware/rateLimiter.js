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

const FREE_TEXT_LIMIT = 10;
const FREE_URL_LIMIT = 3;

function freeTierLimiter() {
  return async (req, res, next) => {
    if (!req.user || req.user.tier === 'PRO') return next();

    const prisma = req.app.get('prisma');
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const isUrlScan = !!req.body.url;

    try {
      const count = await prisma.scan.count({
        where: {
          userId: req.user.userId,
          createdAt: { gte: startOfMonth },
          verdict: { not: 'INCONCLUSIVE' },
          inputType: isUrlScan ? 'URL' : 'TEXT',
        },
      });

      const limit = isUrlScan ? FREE_URL_LIMIT : FREE_TEXT_LIMIT;
      const label = isUrlScan ? 'URL' : 'text';

      if (count >= limit) {
        return res.status(429).json({
          error: 'MONTHLY_LIMIT_REACHED',
          message: `You've used all ${limit} free ${label} scans this month. Upgrade to Pro for unlimited scans.`,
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
  return async (req, res, next) => {
    if (!req.user) {
      return anonLimiter(req, res, next);
    }
    if (req.user.tier === 'PRO') {
      const prisma = req.app.get('prisma');
      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { proExpiresAt: true },
      });
      // null proExpiresAt = Stripe subscriber or permanent, skip check
      if (!user?.proExpiresAt || user.proExpiresAt > new Date()) {
        return next();
      }
      // Expired admin grant — revert to FREE
      await prisma.user.update({
        where: { id: req.user.userId },
        data: { tier: 'FREE', proExpiresAt: null },
      });
      req.user.tier = 'FREE';
      // Fall through to free-tier limit check
    }
    return freeLimit(req, res, next);
  };
}

module.exports = { createAnonymousLimiter, freeTierLimiter, scanRateLimiter };

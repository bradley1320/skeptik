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
  const freeLimit = freeTierLimiter();
  return async (req, res, next) => {
    if (req.user.tier === 'PRO') {
      const prisma = req.app.get('prisma');
      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { proExpiresAt: true, tier: true },
      });
      // If DB says they're not PRO anymore (e.g. Stripe cancellation), override the JWT claim
      if (!user || user.tier !== 'PRO') {
        req.user.tier = 'FREE';
        // Fall through to free-tier limit check
      } else if (!user.proExpiresAt || user.proExpiresAt > new Date()) {
        return next(); // Legitimately PRO
      } else {
        // Expired admin grant — revert to FREE
        await prisma.user.update({
          where: { id: req.user.userId },
          data: { tier: 'FREE', proExpiresAt: null },
        });
        req.user.tier = 'FREE';
        // Fall through to free-tier limit check
      }
    }
    return freeLimit(req, res, next);
  };
}

module.exports = { freeTierLimiter, scanRateLimiter };

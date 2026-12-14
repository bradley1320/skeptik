const crypto = require('crypto');
const { success, error } = require('../../utils/responses');
const { sanitizeText } = require('../../utils/sanitize');
const { ScannerService } = require('./scanner.service');
const { toPublicScan } = require('./scanner.share');
const { resolveTimeZone, dayKey, recentDayKeys, startOfDay } = require('../../utils/localDay');

const scanner = new ScannerService();
// Must stay in sync with MAX_TEXT_LENGTH in scanner.service.js — see the ReDoS note there.
const MAX_TEXT_LENGTH = 15000;

async function scanText(req, res, next) {
  try {
    const { text } = req.body;

    if (!text || typeof text !== 'string') {
      return error(res, 'VALIDATION_ERROR', 'Text is required and must be a string');
    }

    if (text.length > MAX_TEXT_LENGTH) {
      return error(res, 'VALIDATION_ERROR', `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters`);
    }

    const sanitizedText = sanitizeText(text);

    if (!sanitizedText.trim()) {
      return error(res, 'VALIDATION_ERROR', 'Text must contain meaningful content after sanitization');
    }

    const result = scanner.analyzeText(sanitizedText);

    // An inconclusive scan analyzed nothing, so there is nothing worth keeping. Skipping the
    // write keeps junk out of the user's history and stops unscored input from being a free,
    // unbounded write path (the daily limiter already excludes INCONCLUSIVE from its count).
    if (result.verdict === 'inconclusive') {
      return success(res, result);
    }

    const prisma = req.app.get('prisma');
    await prisma.scan.create({
      data: {
        userId: req.user.userId,
        inputType: 'TEXT',
        inputText: sanitizedText,
        trustScore: result.trustScore,
        verdict: result.verdict.toUpperCase(),
        flags: result.flags,
        metadata: result.metadata,
      },
    });

    return success(res, result);
  } catch (err) {
    next(err);
  }
}

async function getScanHistory(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const prisma = req.app.get('prisma');

    // Build dynamic where clause from query params
    const where = { userId: req.user.userId };

    // Verdict filter (e.g. ?verdict=SAFE or ?verdict=SCAM)
    const validVerdicts = ['SAFE', 'SUSPICIOUS', 'LIKELY_SCAM', 'SCAM', 'INCONCLUSIVE'];
    if (req.query.verdict && validVerdicts.includes(req.query.verdict.toUpperCase())) {
      where.verdict = req.query.verdict.toUpperCase();
    }

    // Text search — limit length to prevent abuse
    if (req.query.search && typeof req.query.search === 'string' && req.query.search.trim()) {
      const term = req.query.search.trim().slice(0, 200);
      where.inputText = { contains: term, mode: 'insensitive' };
    }

    const [scans, total] = await Promise.all([
      prisma.scan.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.scan.count({ where }),
    ]);

    return success(res, {
      scans,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getScanById(req, res, next) {
  try {
    const { id } = req.params;
    const prisma = req.app.get('prisma');

    const scan = await prisma.scan.findUnique({
      where: { id },
    });

    if (!scan) {
      return error(res, 'NOT_FOUND', 'Scan not found', 404);
    }

    if (scan.userId !== req.user.userId) {
      return error(res, 'NOT_FOUND', 'Scan not found', 404);
    }

    return success(res, scan);
  } catch (err) {
    next(err);
  }
}

async function getAnalytics(req, res, next) {
  try {
    const prisma = req.app.get('prisma');
    const userId = req.user.userId;

    // Days are the user's, from the browser's zone: see utils/localDay.
    const timeZone = resolveTimeZone(req.query.tz);
    const thirtyDaysAgo = startOfDay(30, timeZone);

    // Use aggregation queries instead of loading all scans into memory
    const [recentScans, verdictGroups, totalScans, avgResult] = await Promise.all([
      // Scans per day — only fetch date, not full scan objects
      prisma.scan.findMany({
        where: { userId, createdAt: { gte: thirtyDaysAgo } },
        select: { createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      // Verdict distribution via groupBy
      prisma.scan.groupBy({
        by: ['verdict'],
        where: { userId, createdAt: { gte: thirtyDaysAgo } },
        _count: { verdict: true },
      }),
      // Total scans (all time)
      prisma.scan.count({ where: { userId } }),
      // Average trust score
      prisma.scan.aggregate({
        where: { userId, createdAt: { gte: thirtyDaysAgo } },
        _avg: { trustScore: true },
        _count: true,
      }),
    ]);

    // Build scans per day
    const scansPerDay = Object.create(null);
    for (const day of recentDayKeys(30, timeZone)) {
      scansPerDay[day] = 0;
    }
    for (const scan of recentScans) {
      const day = dayKey(scan.createdAt, timeZone);
      scansPerDay[day] = (scansPerDay[day] || 0) + 1;
    }
    const scansOverTime = Object.entries(scansPerDay).map(([date, count]) => ({ date, count }));

    const verdictDistribution = verdictGroups.map((g) => ({ verdict: g.verdict, count: g._count.verdict }));
    const avgTrustScore = avgResult._avg.trustScore != null ? Math.round(avgResult._avg.trustScore) : null;

    return success(res, {
      scansOverTime,
      verdictDistribution,
      totalScans,
      avgTrustScore,
      recentScanCount: avgResult._count,
    });
  } catch (err) {
    next(err);
  }
}

function csvSanitize(value) {
  if (typeof value !== 'string') return value;
  value = value.replace(/[\t\r\n]/g, ' ');
  if (/^[=+@\-]/.test(value)) {
    return "'" + value;
  }
  return value;
}

async function exportScans(req, res, next) {
  try {
    const prisma = req.app.get('prisma');
    const userId = req.user.userId;

    const scans = await prisma.scan.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        createdAt: true,
        verdict: true,
        trustScore: true,
        flags: true,
      },
    });

    const timeZone = resolveTimeZone(req.query.tz);
    const csvHeader = 'Date,Verdict,Trust Score,Flags\n';
    const csvRows = scans.map((scan) => {
      const date = csvSanitize(dayKey(scan.createdAt, timeZone));
      const verdict = csvSanitize(scan.verdict);
      const score = scan.trustScore;
      const flagsSummary = Array.isArray(scan.flags)
        ? `"${scan.flags.map((f) => csvSanitize(f.description || f.rule || '')).join('; ').replace(/"/g, '""')}"`
        : '';
      return `${date},${verdict},${score},${flagsSummary}`;
    }).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="skeptik-scans.csv"');
    return res.send(csvHeader + csvRows);
  } catch (err) {
    next(err);
  }
}

async function shareScan(req, res, next) {
  try {
    const { id } = req.params;
    const prisma = req.app.get('prisma');

    const scan = await prisma.scan.findUnique({ where: { id } });

    if (!scan || scan.userId !== req.user.userId) {
      return error(res, 'NOT_FOUND', 'Scan not found', 404);
    }

    if (scan.shareToken) {
      return success(res, { shareToken: scan.shareToken });
    }

    const shareToken = crypto.randomBytes(16).toString('hex');

    await prisma.scan.update({
      where: { id },
      data: { shareToken },
    });

    return success(res, { shareToken });
  } catch (err) {
    next(err);
  }
}

async function unshareScan(req, res, next) {
  try {
    const { id } = req.params;
    const prisma = req.app.get('prisma');

    const scan = await prisma.scan.findUnique({ where: { id } });

    if (!scan || scan.userId !== req.user.userId) {
      return error(res, 'NOT_FOUND', 'Scan not found', 404);
    }

    await prisma.scan.update({
      where: { id },
      data: { shareToken: null },
    });

    return success(res, { message: 'Scan unshared' });
  } catch (err) {
    next(err);
  }
}

async function getSharedScan(req, res, next) {
  try {
    const { token } = req.params;
    const prisma = req.app.get('prisma');

    const scan = await prisma.scan.findUnique({
      where: { shareToken: token },
      select: {
        id: true,
        trustScore: true,
        verdict: true,
        flags: true,
        metadata: true,
        createdAt: true,
      },
    });

    if (!scan) {
      return error(res, 'NOT_FOUND', 'Shared scan not found', 404);
    }

    // Strip every trace of the posting before this leaves the server. Excluding inputText from
    // the select above is not sufficient: flag evidence and descriptions quoted the text, and
    // legacy metadata can hold a full scraped page. See scanner.share.js.
    return success(res, toPublicScan(scan));
  } catch (err) {
    next(err);
  }
}

module.exports = { scanText, getScanHistory, getScanById, getAnalytics, exportScans, shareScan, unshareScan, getSharedScan };

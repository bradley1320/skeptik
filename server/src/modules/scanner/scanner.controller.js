const crypto = require('crypto');
const { success, error } = require('../../utils/responses');
const { sanitizeText } = require('../../utils/sanitize');
const { ScannerService } = require('./scanner.service');
const { sendScamAlertEmail } = require('../../services/email');

const scanner = new ScannerService();
const MAX_TEXT_LENGTH = 50000;

async function scanAnonymous(req, res, next) {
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

    // If user is authenticated (via optionalAuth), save scan to DB
    if (req.user) {
      const prisma = req.app.get('prisma');
      await prisma.scan.create({
        data: {
          userId: req.user.userId,
          inputType: 'TEXT',
          inputText: sanitizedText,
          inputUrl: null,
          trustScore: result.trustScore,
          verdict: result.verdict.toUpperCase(),
          flags: result.flags,
          metadata: result.metadata,
        },
      });

      // Send scam alert email if verdict is SCAM
      if (result.verdict.toUpperCase() === 'SCAM') {
        const user = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { email: true, emailNotifications: true } });
        if (user?.emailNotifications) {
          sendScamAlertEmail(user.email).catch((e) => console.error('Failed to send scam alert:', e.message));
        }
      }
    }

    return success(res, result);
  } catch (err) {
    next(err);
  }
}

async function scanPro(req, res, next) {
  try {
    const { text, url } = req.body;

    if (!text && !url) {
      return error(res, 'VALIDATION_ERROR', 'Either text or url is required');
    }

    if (text && url) {
      return error(res, 'VALIDATION_ERROR', 'Provide either text or url, not both');
    }

    let result;
    let inputType;
    let inputText = null;
    let inputUrl = null;

    if (text) {
      if (typeof text !== 'string') {
        return error(res, 'VALIDATION_ERROR', 'Text must be a string');
      }

      if (text.length > MAX_TEXT_LENGTH) {
        return error(res, 'VALIDATION_ERROR', `Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters`);
      }

      const sanitizedText = sanitizeText(text);

      if (!sanitizedText.trim()) {
        return error(res, 'VALIDATION_ERROR', 'Text must contain meaningful content after sanitization');
      }

      result = scanner.analyzeText(sanitizedText);
      inputType = 'TEXT';
      inputText = sanitizedText;
    } else {
      if (typeof url !== 'string') {
        return error(res, 'VALIDATION_ERROR', 'URL must be a string');
      }

      try {
        const parsed = new URL(url);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          return error(res, 'VALIDATION_ERROR', 'URL must use http or https protocol');
        }
      } catch {
        return error(res, 'VALIDATION_ERROR', 'Invalid URL format');
      }

      result = await scanner.analyzeUrl(url);
      inputType = 'URL';
      inputUrl = url;
      // Store scraped text if available
      if (result.metadata && result.metadata.inputType === 'url') {
        inputText = result.metadata.scrapedText || null;
      }
    }

    // Don't save inconclusive scans to DB
    if (result.verdict !== 'inconclusive') {
      const prisma = req.app.get('prisma');
      await prisma.scan.create({
        data: {
          userId: req.user.userId,
          inputType,
          inputText,
          inputUrl,
          trustScore: result.trustScore,
          verdict: result.verdict.toUpperCase(),
          flags: result.flags,
          metadata: result.metadata,
        },
      });

      // Send scam alert email if verdict is SCAM
      if (result.verdict.toUpperCase() === 'SCAM') {
        const user = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { email: true, emailNotifications: true } });
        if (user?.emailNotifications) {
          sendScamAlertEmail(user.email).catch((e) => console.error('Failed to send scam alert:', e.message));
        }
      }
    }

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

    // Input type filter (e.g. ?inputType=URL or ?inputType=TEXT)
    if (req.query.inputType && ['TEXT', 'URL'].includes(req.query.inputType.toUpperCase())) {
      where.inputType = req.query.inputType.toUpperCase();
    }

    // Text search (searches inputText and inputUrl) — limit length to prevent abuse
    if (req.query.search && typeof req.query.search === 'string' && req.query.search.trim()) {
      const term = req.query.search.trim().slice(0, 200);
      where.OR = [
        { inputText: { contains: term, mode: 'insensitive' } },
        { inputUrl: { contains: term, mode: 'insensitive' } },
      ];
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

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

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
    const scansPerDay = {};
    for (let d = new Date(thirtyDaysAgo); d <= new Date(); d.setDate(d.getDate() + 1)) {
      scansPerDay[d.toISOString().split('T')[0]] = 0;
    }
    for (const scan of recentScans) {
      const day = scan.createdAt.toISOString().split('T')[0];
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

async function exportScans(req, res, next) {
  try {
    const prisma = req.app.get('prisma');
    const userId = req.user.userId;

    const scans = await prisma.scan.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        createdAt: true,
        inputType: true,
        inputUrl: true,
        verdict: true,
        trustScore: true,
        flags: true,
      },
    });

    const csvHeader = 'Date,Input Type,URL,Verdict,Trust Score,Flags\n';
    const csvRows = scans.map((scan) => {
      const date = scan.createdAt.toISOString().split('T')[0];
      const inputType = scan.inputType;
      const url = scan.inputUrl ? `"${scan.inputUrl.replace(/"/g, '""')}"` : '';
      const verdict = scan.verdict;
      const score = scan.trustScore;
      const flagsSummary = Array.isArray(scan.flags)
        ? `"${scan.flags.map((f) => f.description || f.rule || '').join('; ').replace(/"/g, '""')}"`
        : '';
      return `${date},${inputType},${url},${verdict},${score},${flagsSummary}`;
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
        inputType: true,
        inputUrl: true,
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

    return success(res, scan);
  } catch (err) {
    next(err);
  }
}

module.exports = { scanAnonymous, scanPro, getScanHistory, getScanById, getAnalytics, exportScans, shareScan, unshareScan, getSharedScan };

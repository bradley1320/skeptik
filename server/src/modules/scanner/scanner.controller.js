const crypto = require('crypto');
const { success, error } = require('../../utils/responses');
const { sanitizeText } = require('../../utils/sanitize');
const { ScannerService } = require('./scanner.service');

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

    // Text search (searches inputText and inputUrl)
    if (req.query.search && typeof req.query.search === 'string' && req.query.search.trim()) {
      const term = req.query.search.trim();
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

module.exports = { scanAnonymous, scanPro, getScanHistory, getScanById, shareScan, unshareScan, getSharedScan };

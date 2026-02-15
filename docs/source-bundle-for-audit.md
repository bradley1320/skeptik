# ScamShield Backend — Source Code Bundle
**Purpose:** Security audit review
**Tech Stack:** Node.js, Express, PostgreSQL, Prisma ORM, JWT auth, Stripe integration
**DO NOT suggest changing the tech stack.**

---

## `server/src/app.js`
```javascript
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config');
const errorHandler = require('./middleware/errorHandler');
const createAuthRouter = require('./modules/auth/auth.router');
const webhookRouter = require('./modules/payments/payments.webhook');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const app = express();

// Security headers
app.use(helmet());

// CORS — explicit origin, credentials enabled for httpOnly cookies
app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Stripe webhook needs raw body — must be mounted BEFORE express.json()
app.use('/api/webhooks/stripe', webhookRouter);

// Body parsing with size limit (100KB)
app.use(express.json({ limit: '100kb' }));

// Cookie parser for httpOnly refresh token cookies
app.use(cookieParser());

// Make prisma accessible via req.app.get('prisma')
app.set('prisma', prisma);

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'error' });
  }
});

// --- Route mounts ---
app.use('/api/auth', createAuthRouter(prisma));

const scanRouter = require('./modules/scanner/scanner.router');
const scansRouter = require('./modules/scanner/scans.router');
const usersRouter = require('./modules/users/users.router');
const paymentsRouter = require('./modules/payments/payments.router');

app.use('/api/scan', scanRouter);
app.use('/api/scans', scansRouter);
app.use('/api/users', usersRouter);
app.use('/api/payments', paymentsRouter);

// Global error handler
app.use(errorHandler);

module.exports = { app, prisma };
```

## `server/src/config/index.js`
```javascript
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3001,
  databaseUrl: process.env.DATABASE_URL,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: '15m',
    refreshExpiresIn: '7d',
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    proPriceId: process.env.STRIPE_PRO_PRICE_ID,
  },
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};

module.exports = config;
```

## `server/src/middleware/authenticate.js`
```javascript
const jwt = require('jsonwebtoken');
const config = require('../config');
const { error } = require('../utils/responses');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return error(res, 'UNAUTHORIZED', 'Authentication required', 401);
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.jwt.accessSecret);
    req.user = { userId: decoded.userId, email: decoded.email, tier: decoded.tier };
    next();
  } catch {
    return error(res, 'UNAUTHORIZED', 'Authentication required', 401);
  }
}

module.exports = authenticate;
```

## `server/src/middleware/optionalAuth.js`
```javascript
const jwt = require('jsonwebtoken');
const config = require('../config');

function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.jwt.accessSecret);
    req.user = { userId: decoded.userId, email: decoded.email, tier: decoded.tier };
  } catch {
    req.user = null;
  }

  next();
}

module.exports = { optionalAuth };
```

## `server/src/middleware/rateLimiter.js`
```javascript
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

function freeTierLimiter(prisma) {
  return async (req, res, next) => {
    if (!req.user || req.user.tier === 'PRO') return next();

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

function scanRateLimiter(prisma) {
  const anonLimiter = createAnonymousLimiter();
  const freeLimit = freeTierLimiter(prisma);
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
```

## `server/src/middleware/errorHandler.js`
```javascript
function errorHandler(err, req, res, next) {
  console.error(`[ERROR] ${err.message}`);

  // JSON parse errors
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid JSON in request body',
    });
  }

  // Body too large
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds the 100KB limit.',
    });
  }

  // Prisma unique constraint violation
  if (err.code === 'P2002') {
    return res.status(409).json({
      error: 'CONFLICT',
      message: 'A record with this value already exists.',
    });
  }

  // Prisma record not found
  if (err.code === 'P2025') {
    return res.status(404).json({
      error: 'NOT_FOUND',
      message: 'Record not found.',
    });
  }

  // Custom errors with statusCode
  const statusCode = err.statusCode || 500;
  const message =
    process.env.NODE_ENV === 'production'
      ? 'An unexpected error occurred.'
      : err.message;

  res.status(statusCode).json({
    error: err.errorCode || 'INTERNAL_ERROR',
    message,
  });
}

module.exports = errorHandler;
```

## `server/src/modules/auth/auth.service.js`
```javascript
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../../config');

const SALT_ROUNDS = 12;

class AuthService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async register(email, password) {
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      const err = new Error('An account with this email already exists');
      err.code = 'EMAIL_EXISTS';
      err.statusCode = 409;
      throw err;
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await this.prisma.user.create({
      data: { email: normalizedEmail, passwordHash },
    });

    const tokens = await this._generateTokens(user);

    return {
      user: { id: user.id, email: user.email, tier: user.tier, createdAt: user.createdAt },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async login(email, password) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      const err = new Error('Invalid email or password');
      err.code = 'INVALID_CREDENTIALS';
      err.statusCode = 401;
      throw err;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      const err = new Error('Invalid email or password');
      err.code = 'INVALID_CREDENTIALS';
      err.statusCode = 401;
      throw err;
    }

    const tokens = await this._generateTokens(user);

    return {
      user: { id: user.id, email: user.email, tier: user.tier, createdAt: user.createdAt },
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refresh(refreshToken) {
    if (!refreshToken) {
      const err = new Error('Invalid or expired refresh token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    const record = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
    });

    if (!record || record.expiresAt < new Date()) {
      // Clean up expired record if it exists
      if (record) {
        await this.prisma.refreshToken.delete({ where: { id: record.id } });
      }
      const err = new Error('Invalid or expired refresh token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, config.jwt.refreshSecret);
    } catch {
      await this.prisma.refreshToken.delete({ where: { id: record.id } });
      const err = new Error('Invalid or expired refresh token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.userId },
    });

    if (!user) {
      await this.prisma.refreshToken.delete({ where: { id: record.id } });
      const err = new Error('Invalid or expired refresh token');
      err.code = 'INVALID_TOKEN';
      err.statusCode = 401;
      throw err;
    }

    const accessToken = jwt.sign(
      { userId: user.id, email: user.email, tier: user.tier },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn }
    );

    return { accessToken };
  }

  async logout(refreshToken) {
    if (!refreshToken) return;

    await this.prisma.refreshToken.deleteMany({
      where: { token: refreshToken },
    });
  }

  async _generateTokens(user) {
    const accessToken = jwt.sign(
      { userId: user.id, email: user.email, tier: user.tier },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn }
    );

    const refreshTokenRecord = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: 'placeholder',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const refreshToken = jwt.sign(
      { userId: user.id, tokenId: refreshTokenRecord.id },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshExpiresIn }
    );

    await this.prisma.refreshToken.update({
      where: { id: refreshTokenRecord.id },
      data: { token: refreshToken },
    });

    return { accessToken, refreshToken };
  }
}

module.exports = AuthService;
```

## `server/src/modules/auth/auth.controller.js`
```javascript
const config = require('../../config');
const { success, error } = require('../../utils/responses');

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: config.env === 'production',
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

function makeController(authService) {
  async function register(req, res, next) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return error(res, 'VALIDATION_ERROR', 'Email and password are required', 400);
      }

      if (password.length < 8) {
        return error(res, 'VALIDATION_ERROR', 'Password must be at least 8 characters', 400);
      }

      if (!/\d/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one number', 400);
      }

      if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
        return error(res, 'VALIDATION_ERROR', 'Password must contain at least one special character', 400);
      }

      const result = await authService.register(email, password);

      res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
      return success(res, { user: result.user, accessToken: result.accessToken }, 201);
    } catch (err) {
      if (err.code === 'EMAIL_EXISTS') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function login(req, res, next) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return error(res, 'VALIDATION_ERROR', 'Email and password are required', 400);
      }

      const result = await authService.login(email, password);

      res.cookie('refreshToken', result.refreshToken, COOKIE_OPTIONS);
      return success(res, { user: result.user, accessToken: result.accessToken });
    } catch (err) {
      if (err.code === 'INVALID_CREDENTIALS') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function refresh(req, res, next) {
    try {
      const refreshToken = req.cookies?.refreshToken;
      const result = await authService.refresh(refreshToken);
      return success(res, result);
    } catch (err) {
      if (err.code === 'INVALID_TOKEN') {
        return error(res, err.code, err.message, err.statusCode);
      }
      next(err);
    }
  }

  async function logout(req, res, next) {
    try {
      const refreshToken = req.cookies?.refreshToken;
      await authService.logout(refreshToken);
      res.clearCookie('refreshToken', { path: '/' });
      return success(res, { message: 'Logged out successfully' });
    } catch (err) {
      next(err);
    }
  }

  return { register, login, refresh, logout };
}

module.exports = makeController;
```

## `server/src/modules/auth/auth.router.js`
```javascript
const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const AuthService = require('./auth.service');
const makeController = require('./auth.controller');
const authenticate = require('../../middleware/authenticate');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window
  keyGenerator: (req) => req.ip,
  handler: (req, res) => {
    res.status(429).json({
      error: 'RATE_LIMITED',
      message: 'Too many attempts. Please try again in 15 minutes.',
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
});

function createAuthRouter(prisma) {
  const router = Router();
  const authService = new AuthService(prisma);
  const controller = makeController(authService);

  router.post('/register', authLimiter, controller.register);
  router.post('/login', authLimiter, controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', authenticate, controller.logout);

  return router;
}

module.exports = createAuthRouter;
```

## `server/src/modules/scanner/scanner.controller.js`
```javascript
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

    const [scans, total] = await Promise.all([
      prisma.scan.findMany({
        where: { userId: req.user.userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.scan.count({
        where: { userId: req.user.userId },
      }),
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

module.exports = { scanAnonymous, scanPro, getScanHistory, getScanById };
```

## `server/src/modules/scanner/scanner.service.js`
```javascript
/**
 * ScamShield Scanner Service
 * Orchestrates rule checking, scoring, and verdict determination.
 */

const { rules } = require('./scanner.rules');

const SEVERITY_DEDUCTIONS = {
  low: 5,
  medium: 10,
  high: 20,
};

const MAX_TEXT_LENGTH = 50000;

class ScannerService {
  /**
   * Analyze job posting text for scam indicators.
   * @param {string} text - Raw job posting text (max 50,000 characters)
   * @returns {object} ScanResult
   */
  analyzeText(text) {
    // Input validation
    if (typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('Text must be a non-empty string');
    }

    if (text.length > MAX_TEXT_LENGTH) {
      throw new Error(`Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters`);
    }

    // Run all rules against text
    const flags = [];
    for (const rule of rules) {
      const result = rule.check(text);
      if (result) {
        flags.push(result);
      }
    }

    // Compute score and verdict
    const { trustScore, verdict } = this._computeScore(flags);

    return {
      trustScore,
      verdict,
      flags,
      metadata: {
        inputType: 'text',
        analyzedAt: new Date().toISOString(),
        rulesChecked: rules.length,
        flagsFound: flags.length,
      },
    };
  }

  /**
   * Fetch job posting from URL, then analyze.
   * @param {string} url - URL of job posting
   * @returns {object} ScanResult
   */
  async analyzeUrl(url) {
    if (typeof url !== 'string' || url.trim().length === 0) {
      throw new Error('URL must be a non-empty string');
    }

    let scrapeResult;
    try {
      const { scrapeUrl } = require('./scanner.scraper');
      scrapeResult = await scrapeUrl(url);
    } catch (err) {
      // If the scraper module doesn't exist yet or scraping fails,
      // return an inconclusive result
      return {
        trustScore: 0,
        verdict: 'inconclusive',
        flags: [],
        metadata: {
          inputType: 'url',
          analyzedAt: new Date().toISOString(),
          rulesChecked: 0,
          flagsFound: 0,
          error: err.message || 'Could not reach this URL',
        },
      };
    }

    // If scrape returned no text, return inconclusive
    if (!scrapeResult || !scrapeResult.text || scrapeResult.text.trim().length === 0) {
      return {
        trustScore: 0,
        verdict: 'inconclusive',
        flags: [],
        metadata: {
          inputType: 'url',
          analyzedAt: new Date().toISOString(),
          rulesChecked: 0,
          flagsFound: 0,
          error: 'Could not extract job posting content',
        },
      };
    }

    // Analyze the scraped text
    const result = this.analyzeText(scrapeResult.text);

    // Override metadata to reflect URL input
    result.metadata.inputType = 'url';

    return result;
  }

  /**
   * Compute trust score and verdict from flags.
   * @param {Array} flags - Array of flag objects
   * @returns {{ trustScore: number, verdict: string }}
   */
  _computeScore(flags) {
    // Critical override: any critical flag forces score to 0 and verdict to "scam"
    const hasCritical = flags.some((f) => f.severity === 'critical');
    if (hasCritical) {
      return { trustScore: 0, verdict: 'scam' };
    }

    // Calculate deductions from non-critical flags
    let score = 100;
    for (const flag of flags) {
      const deduction = SEVERITY_DEDUCTIONS[flag.severity] || 0;
      score -= deduction;
    }

    // Compound penalty: multiple flags together are worse than the sum of parts
    if (flags.length >= 3) {
      score -= 15;
    }

    // Floor at 0
    score = Math.max(0, score);

    // Determine verdict based on thresholds
    let verdict;
    if (score >= 80) {
      verdict = 'safe';
    } else if (score >= 60) {
      verdict = 'suspicious';
    } else if (score >= 40) {
      verdict = 'likely_scam';
    } else {
      verdict = 'scam';
    }

    return { trustScore: score, verdict };
  }
}

module.exports = { ScannerService };
```

## `server/src/modules/scanner/scanner.rules.js`
```javascript
/**
 * ScamShield Scanner Rules Engine
 * 17 red flag rules for detecting scam job postings.
 * Each rule takes job posting text and returns a flag object or null.
 */

const rules = [
  {
    id: 'urgency_language',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\bapply\s+now\b/i,
        /\bapply\s+today\b/i,
        /\bstart\s+today\b/i,
        /\blimited\s+time\b/i,
        /\bact\s+fast\b/i,
        /\basap\b/i,
        /\bimmediately\b/i,
        /\bhurry\b/i,
        /\blimited\s+spots?\b/i,
        /\bfilling\s+(?:up\s+)?fast\b/i,
        /\bfirst\s+come\b/i,
        /\bwon'?t\s+last\b/i,
        /\bdon'?t\s+miss\b/i,
        /\bexpires?\s+(?:in\s+)?\d+\s+hours?\b/i,
        /\btime[- ]sensitive\b/i,
        /\bthis\s+(?:week|opportunity)\s+(?:only|won'?t\s+last)\b/i,
        /\bbefore\s+(?:it'?s?\s+)?(?:too\s+late|gone|positions?\s+fill)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Posting uses urgency tactics: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'unrealistic_salary',
    severity: 'high',
    check(text) {
      const patterns = [
        /\$\s*\d{1,3},?\d{3,}\s*\/?\s*(?:per\s+)?(?:week|wk)\b/i,
        /\$\s*\d{3,}\s*\/?\s*(?:per\s+)?(?:day|daily)\b/i,
        /\bsix\s+figures?\b[^.]*\bno\s+experience\b/i,
        /\bno\s+experience\b[^.]*\bsix\s+figures?\b/i,
        /\bearn\s+\$\s*\d{1,3},?\d{3,}\s*(?:from\s+home|weekly|per\s+week)\b/i,
        /\$\s*\d{1,3},?\d{3,}\s*(?:[-\/]\s*\$?\s*\d{1,3},?\d{3,}\s*)?(?:per\s+)?(?:week|wk)\b/i,
        /\bmake\s+\$\s*\d{1,3},?\d{3,}\s*(?:from\s+home|weekly|per\s+week|a\s+week)\b/i,
        // Range formats: $X-$Y/day
        /\$\s*\d{3,}\s*[-–]\s*\$?\s*\d{3,}\s*(?:per\s+)?(?:day|daily)\b/i,
        // High hourly + no experience combo
        /\bno\s+experience\b[\s\S]{0,200}\$\s*[3-9]\d\s*(?:[-–\/]\s*\$?\s*\d+\s*)?(?:per\s+)?(?:hour|hr)\b/i,
        /\$\s*[3-9]\d\s*(?:[-–\/]\s*\$?\s*\d+\s*)?(?:per\s+)?(?:hour|hr)\b[\s\S]{0,200}\bno\s+experience\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Unrealistic salary claim detected: "${match[0].slice(0, 80)}"`,
            evidence: extractEvidence(text, match.index, Math.min(match[0].length, 80)),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'personal_info_request',
    severity: 'critical',
    check(text) {
      const patterns = [
        /\b(?:ssn|social\s+security(?:\s+number)?)\b/i,
        /\bbank\s+(?:account|details|information|routing)\b/i,
        /\bcredit\s+card(?:\s+(?:number|info|information|details))?\b/i,
        /\brouting\s+number\b/i,
        /\baccount\s+number\b/i,
        /\bdate\s+of\s+birth\b/i,
        /\b(?:DOB|d\.o\.b\.)\b/,
        /\bgovernment[- ]issued\s+(?:id|photo\s+id|identification)\b/i,
        /\b(?:send|provide|submit|share|give)\b[^.]{0,120}\b(?:passport|driver'?s?\s+licen[cs]e)\b/i,
        /\b(?:passport|driver'?s?\s+licen[cs]e)\b[^.]{0,120}\b(?:send|provide|submit|share|give|copy|upload)\b/i,
        /\bcopy\s+of\s+(?:your\s+)?(?:id|passport|driver'?s?\s+licen[cs]e|photo\s+id)\b/i,
        /\bphoto\s+of\s+(?:your\s+)?(?:id|passport|driver'?s?\s+licen[cs]e)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Requests sensitive personal information: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'upfront_payment',
    severity: 'critical',
    check(text) {
      const patterns = [
        /\bpay\s+(?:for\s+)?(?:training|materials)\b/i,
        /\bbuy\s+(?:equipment|supplies|materials|starter\s+kit)\b/i,
        /\bprocessing\s+fee\b/i,
        /\bbackground\s+check\s+fee\b/i,
        /\bstarter\s+kit\s+cost\b/i,
        /\b(?:registration|application|enrollment)\s+fee\b/i,
        /\brequire[ds]?\s+(?:a\s+)?(?:deposit|payment|fee)\s+(?:before|upfront|in\s+advance)\b/i,
        /\b(?:deposit|payment|fee)\s+(?:required|needed)\s+(?:before|upfront|to\s+start|to\s+begin)\b/i,
        /\b(?:pay|send|submit)\b[^.]{0,40}\$\s*\d+\s*(?:fee|deposit|payment)\b/i,
        /\$\s*\d+\s*(?:fee|deposit|payment)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Requires upfront payment: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  // -- NEW: Wire transfer / money wiring --
  {
    id: 'wire_transfer',
    severity: 'critical',
    check(text) {
      const patterns = [
        /\bwestern\s+union\b/i,
        /\bmoney\s*gram\b/i,
        /\bwire\s+(?:the\s+)?(?:funds?|money|remaining|rest|transfer)\b/i,
        /\bwire\s+(?:it|them|payment)\b/i,
        /\bmoney\s+order\b/i,
        /\bsend\s+(?:the\s+)?(?:remaining|rest)\s+(?:funds?|money|amount)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Involves wire transfer or money wiring: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  // -- NEW: Messaging app redirect --
  {
    id: 'messaging_app_redirect',
    severity: 'high',
    check(text) {
      const patterns = [
        /\b(?:contact|add|message|reach|text|chat\s+with|join)\b[^.]{0,60}\b(?:telegram|whatsapp|whats\s*app)\b/i,
        /\b(?:telegram|whatsapp|whats\s*app)\b[^.]{0,60}\b(?:contact|add|message|reach|text)\b/i,
        /\b(?:telegram|whatsapp|whats\s*app)\s*(?:@|:)\s*\S+/i,
        /(?:@\w+)\s*(?:on\s+)?(?:telegram|whatsapp|whats\s*app)\b/i,
        /\bon\s+(?:telegram|whatsapp|whats\s*app)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Redirects communication to messaging app: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  // -- NEW: Cryptocurrency payment --
  {
    id: 'crypto_payment',
    severity: 'high',
    check(text) {
      const patterns = [
        /\b(?:pay(?:ment|ments)?|paid|salary|compensation|earn(?:ings?)?)\b[^.]{0,60}\b(?:crypto(?:currency)?|bitcoin|btc|ethereum|eth|usdt|tether)\b/i,
        /\b(?:crypto(?:currency)?|bitcoin|btc|ethereum|eth|usdt|tether)\b[^.]{0,60}\b(?:pay(?:ment|ments)?|paid|transfer|deposit|send)\b/i,
        /\bvia\s+(?:crypto(?:currency)?|bitcoin|btc|ethereum)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Payment involves cryptocurrency: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  // -- NEW: Check deposit scam --
  {
    id: 'check_deposit_scam',
    severity: 'critical',
    check(text) {
      const patterns = [
        /\bdeposit\s+(?:the\s+)?(?:check|cheque)\b/i,
        /\bcash\s+(?:the\s+)?(?:check|cheque)\b/i,
        /\b(?:check|cheque)\b[^.]{0,60}\b(?:deposit|cash|bank)\b/i,
        /\bcheck\s+(?:in\s+)?advance\b/i,
        /\breceive\s+(?:a\s+|your\s+)?(?:first\s+)?check\b/i,
        /\bkeep\s+\$\s*\d+\s*(?:as\s+)?(?:your|payment|pay|salary|commission)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Check deposit scam pattern detected: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  // -- NEW: Defensive language --
  {
    id: 'defensive_language',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\bthis\s+is\s+(?:not|n['']t)\s+a?\s*scam\b/i,
        /\bnot\s+a\s+scam\b/i,
        /\b(?:100|one\s+hundred)\s*%?\s*(?:legit(?:imate)?|real|genuine)\b/i,
        /\btrust\s+(?:me|us)\b/i,
        /\bI\s+(?:promise|assure|guarantee)\s+(?:you\s+)?(?:this\s+is|it'?s?)\s+(?:real|legit|legitimate)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Uses defensive language (a classic scam tell): "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'vague_company',
    severity: 'medium',
    check(text) {
      const vaguePatterns = [
        /\ba\s+leading\s+company\b/i,
        /\bfast[- ]growing\s+company\b/i,
        /\btop\s+company\b/i,
        /\bwell[- ]known\s+(?:company|organization|firm)\b/i,
        /\breputable\s+(?:company|organization|firm)\b/i,
        /\bour\s+company\b(?![^.]*(?:inc|llc|ltd|corp|\.com))/i,
        /\bmajor\s+(?:company|corporation|firm)\b/i,
        /\binternational\s+(?:company|organization|firm)\b/i,
      ];
      for (const pattern of vaguePatterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Vague company description with no specific name: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'generic_email',
    severity: 'medium',
    check(text) {
      const emailPattern = /[\w.+-]+@(gmail|yahoo|hotmail|outlook)\.\w+/i;
      const match = text.match(emailPattern);
      if (match) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Uses a generic email provider (${match[1]}) instead of a company domain`,
          evidence: extractEvidence(text, match.index, match[0].length),
        };
      }
      return null;
    },
  },

  {
    id: 'no_interview',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\bguaranteed\s+(?:position|job|hire|employment)\b/i,
        /\bno\s+interview\b/i,
        /\bhired\s+immediately\b/i,
        /\bstart\s+right\s+away\b/i,
        /\bno\s+interview\s+(?:required|needed|necessary)\b/i,
        /\binstant(?:ly)?\s+hired?\b/i,
        /\byou\s+(?:have\s+been|'ve\s+been|are)\s+(?:selected|chosen|hired)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Promises hiring without proper process: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'too_good_to_be_true',
    severity: 'high',
    check(text) {
      const hasWorkFromHome =
        /\b(?:work\s+from\s+home|remote\s+work|work\s+remotely|home[- ]based)\b/i.test(text);
      const hasHighPay =
        /\$\s*\d{1,3},?\d{3,}|\bhigh\s+(?:pay|salary|income|earning)\b|\btop\s+(?:pay|salary)\b|\bsix\s+figures?\b/i.test(
          text
        );
      const hasNoExperience =
        /\bno\s+experience\s+(?:needed|required|necessary)\b|\bno\s+experience\b|\bno\s+skills?\s+(?:needed|required)\b/i.test(
          text
        );

      // All 3 present = strongest signal
      if (hasWorkFromHome && hasHighPay && hasNoExperience) {
        return {
          rule: this.id,
          severity: this.severity,
          description:
            'Combines work-from-home, high pay, and no experience needed — a common scam pattern',
          evidence: 'Multiple indicators: work from home + high pay + no experience required',
        };
      }

      // 2 of 3: WFH + no experience (scam recruiters lure with easy remote work)
      if (hasWorkFromHome && hasNoExperience) {
        return {
          rule: this.id,
          severity: this.severity,
          description:
            'Combines work-from-home with no experience needed — a common scam lure',
          evidence: 'Indicators: work from home + no experience required',
        };
      }

      // 2 of 3: high pay + no experience
      if (hasHighPay && hasNoExperience) {
        return {
          rule: this.id,
          severity: this.severity,
          description:
            'Combines high pay with no experience needed — unrealistic for legitimate employers',
          evidence: 'Indicators: high pay + no experience required',
        };
      }

      return null;
    },
  },

  {
    id: 'missing_requirements',
    severity: 'low',
    check(text) {
      const requirementKeywords =
        /\b(?:qualifications?|requirements?|skills?|experience|degree|education|bachelor|master|certification|certified|must\s+have|required|preferred)\b/i;
      if (!requirementKeywords.test(text)) {
        return {
          rule: this.id,
          severity: this.severity,
          description: 'No job qualifications, skills, or experience requirements mentioned',
          evidence: 'No requirements section found in posting',
        };
      }
      return null;
    },
  },

  {
    id: 'poor_formatting',
    severity: 'low',
    check(text) {
      const issues = [];

      // Check excessive ALL CAPS (>30% of alphabetic characters)
      const alphaChars = text.replace(/[^a-zA-Z]/g, '');
      if (alphaChars.length > 20) {
        const upperChars = alphaChars.replace(/[^A-Z]/g, '');
        const capsRatio = upperChars.length / alphaChars.length;
        if (capsRatio > 0.3) {
          issues.push('excessive ALL CAPS');
        }
      }

      // Check excessive exclamation marks (>5)
      const exclamationCount = (text.match(/!/g) || []).length;
      if (exclamationCount > 5) {
        issues.push(`${exclamationCount} exclamation marks`);
      }

      // Check excessive emojis
      const emojiPattern =
        /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;
      const emojiCount = (text.match(emojiPattern) || []).length;
      if (emojiCount > 5) {
        issues.push(`${emojiCount} emojis`);
      }

      if (issues.length > 0) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Poor formatting detected: ${issues.join(', ')}`,
          evidence: issues.join('; '),
        };
      }
      return null;
    },
  },

  {
    id: 'suspicious_url',
    severity: 'medium',
    check(text) {
      // Check for URL shorteners
      const shortenerPattern =
        /(?:https?:\/\/)?(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|buff\.ly|adf\.ly|tiny\.cc)\/\S+/i;
      const shortenerMatch = text.match(shortenerPattern);
      if (shortenerMatch) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Contains a URL shortener which can hide the true destination: "${shortenerMatch[0]}"`,
          evidence: extractEvidence(text, shortenerMatch.index, shortenerMatch[0].length),
        };
      }

      // Check for mismatched domains (e.g., text says "Google" but links to different domain)
      const urlPattern = /https?:\/\/([a-zA-Z0-9.-]+)/gi;
      let urlMatch;
      while ((urlMatch = urlPattern.exec(text)) !== null) {
        const domain = urlMatch[1].toLowerCase();
        // Check if domain looks suspicious (very long subdomains, known phishing patterns)
        if (domain.split('.').length > 4) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `URL has an unusually complex domain structure: "${domain}"`,
            evidence: extractEvidence(text, urlMatch.index, urlMatch[0].length),
          };
        }
      }

      return null;
    },
  },

  {
    id: 'contact_mismatch',
    severity: 'medium',
    check(text) {
      // Extract email domain
      const emailMatch = text.match(/[\w.+-]+@([\w.-]+\.\w+)/i);
      if (!emailMatch) return null;

      const emailDomain = emailMatch[1].toLowerCase();

      // Skip generic email providers — that's handled by generic_email rule
      const genericProviders = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
      if (genericProviders.includes(emailDomain)) return null;

      // Extract company names mentioned in the text
      const companyPatterns = [
        /(?:company|employer|organization|firm)\s*:\s*([A-Z][\w\s&]+?)(?:\s*[,.\n])/i,
        /(?:at|for|with|join)\s+([A-Z][\w\s&]{2,30}?)\s+(?:inc|llc|ltd|corp|co\b|group|global|international)/i,
        /([A-Z][\w\s&]{2,30}?)\s+(?:inc|llc|ltd|corp|co\b)\.?(?:\s|,|\.|\n|$)/i,
      ];

      for (const pattern of companyPatterns) {
        const companyMatch = text.match(pattern);
        if (companyMatch) {
          const companyName = companyMatch[1].trim().toLowerCase().replace(/\s+/g, '');
          const emailDomainBase = emailDomain.split('.')[0].toLowerCase();

          if (
            companyName.length > 2 &&
            emailDomainBase.length > 2 &&
            !emailDomainBase.includes(companyName) &&
            !companyName.includes(emailDomainBase)
          ) {
            return {
              rule: this.id,
              severity: this.severity,
              description: `Contact email domain (${emailDomain}) doesn't match the company mentioned (${companyMatch[1].trim()})`,
              evidence: `Company: "${companyMatch[1].trim()}", Email: "${emailMatch[0]}"`,
            };
          }
        }
      }

      return null;
    },
  },
];

/**
 * Extract a snippet of evidence text around a match.
 * Returns up to 100 characters centered on the match.
 */
function extractEvidence(text, matchIndex, matchLength) {
  const contextChars = 40;
  const start = Math.max(0, matchIndex - contextChars);
  const end = Math.min(text.length, matchIndex + matchLength + contextChars);
  let snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
  if (start > 0) snippet = '...' + snippet;
  if (end < text.length) snippet = snippet + '...';
  return snippet;
}

module.exports = { rules };
```

## `server/src/modules/scanner/scanner.scraper.js`
```javascript
const axios = require('axios');
const cheerio = require('cheerio');
const dns = require('dns');
const { URL } = require('url');

/**
 * Check if an IP address falls within a blocked range (private, loopback, link-local).
 */
function isBlockedIP(ip) {
  // IPv6 checks
  if (ip === '::1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7
  if (ip.toLowerCase().startsWith('fe80')) return true; // fe80::/10

  // IPv4 checks
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4) return false;

  const [a, b] = parts;

  if (a === 127) return true;                          // 127.0.0.0/8
  if (a === 10) return true;                           // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
  if (a === 192 && b === 168) return true;             // 192.168.0.0/16
  if (a === 169 && b === 254) return true;             // 169.254.0.0/16
  if (a === 0 && parts[1] === 0 && parts[2] === 0 && parts[3] === 0) return true; // 0.0.0.0

  return false;
}

/**
 * Extract meaningful text content from HTML using cheerio.
 */
function extractText(html) {
  const $ = cheerio.load(html);

  // Remove non-content elements
  $('script, style, nav, footer, header, aside, noscript, iframe').remove();

  // Try to find main content via specific selectors
  const contentSelectors = [
    'main',
    'article',
    '[role="main"]',
    '.job-description',
    '#job-description',
    '.posting-description',
    '.job-posting',
    '.job-details',
    '.job-content',
  ];

  let text = '';

  for (const selector of contentSelectors) {
    const el = $(selector);
    if (el.length) {
      text = el.text();
      break;
    }
  }

  // Fall back to body text
  if (!text) {
    text = $('body').text();
  }

  // Clean whitespace: collapse runs of whitespace into single spaces, trim
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}

/**
 * Scrape a URL with SSRF protection and return extracted text.
 *
 * @param {string} url - The URL to scrape
 * @returns {Promise<{success: boolean, text?: string, error?: string, message?: string}>}
 */
async function scrapeUrl(url) {
  // 1. Parse and validate URL
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { success: false, error: 'INVALID_URL', message: 'Invalid URL provided' };
  }

  // 2. Only allow http and https schemes
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
  }

  // 3. Block known dangerous hostnames
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname === '0.0.0.0') {
    return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
  }

  // 4. Resolve hostname to IP and check against blocklist
  let resolved;
  try {
    resolved = await dns.promises.lookup(hostname);
  } catch {
    return { success: false, error: 'TIMEOUT', message: 'Could not reach this URL' };
  }

  if (isBlockedIP(resolved.address)) {
    return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
  }

  // 5. Make the HTTP request
  let response;
  try {
    response = await axios.get(url, {
      timeout: 10000,
      maxContentLength: 2 * 1024 * 1024,
      maxBodyLength: 2 * 1024 * 1024,
      maxRedirects: 5,
      headers: {
        'User-Agent': 'ScamShield/1.0 (Job Posting Analyzer)',
        'Accept': 'text/html',
      },
      responseType: 'text',
      validateStatus: (status) => status < 400,
    });
  } catch (err) {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' || err.message?.includes('timeout')) {
      return { success: false, error: 'TIMEOUT', message: 'Could not reach this URL' };
    }
    if (err.response) {
      const status = err.response.status;
      if (status === 403 || status === 404) {
        return { success: false, error: 'BLOCKED', message: 'Page blocked or not found — try pasting the text instead' };
      }
    }
    return { success: false, error: 'BLOCKED', message: 'Page blocked or not found — try pasting the text instead' };
  }

  // 6. Verify content type is HTML
  const contentType = response.headers['content-type'] || '';
  if (!contentType.includes('text/html')) {
    return { success: false, error: 'EMPTY', message: 'Could not extract job posting content' };
  }

  // 7. Extract text from HTML
  const text = extractText(response.data);

  if (!text || text.length < 20) {
    return { success: false, error: 'EMPTY', message: 'Could not extract job posting content' };
  }

  return { success: true, text };
}

module.exports = { scrapeUrl };
```

## `server/src/modules/scanner/scanner.router.js`
```javascript
const router = require('express').Router();
const { optionalAuth } = require('../../middleware/optionalAuth');
const authenticate = require('../../middleware/authenticate');
const { scanRateLimiter } = require('../../middleware/rateLimiter');
const controller = require('./scanner.controller');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const limiter = scanRateLimiter(prisma);

router.post('/', optionalAuth, limiter, controller.scanAnonymous);
router.post('/pro', authenticate, limiter, controller.scanPro);

module.exports = router;
```

## `server/src/modules/scanner/scans.router.js`
```javascript
const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./scanner.controller');

router.get('/', authenticate, controller.getScanHistory);
router.get('/:id', authenticate, controller.getScanById);

module.exports = router;
```

## `server/src/modules/payments/payments.router.js`
```javascript
const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./payments.controller');

router.post('/checkout', authenticate, controller.createCheckout);
router.post('/portal', authenticate, controller.createPortal);

module.exports = router;
```

## `server/src/modules/payments/payments.webhook.js`
```javascript
const express = require('express');
const router = express.Router();
const { PaymentsService } = require('./payments.service');

router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  const prisma = req.app.get('prisma');
  const service = new PaymentsService(prisma);
  const sig = req.headers['stripe-signature'];

  try {
    await service.handleWebhook(req.body, sig);
    res.json({ received: true });
  } catch (err) {
    console.error('Webhook error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
```

## `server/src/modules/users/users.controller.js`
```javascript
const { success, error } = require('../../utils/responses');
const { UsersService } = require('./users.service');

let usersService;

function getService(prisma) {
  if (!usersService) {
    usersService = new UsersService(prisma);
  }
  return usersService;
}

async function getProfile(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    const user = await service.getProfile(req.user.userId);

    if (!user) {
      return error(res, 'NOT_FOUND', 'User not found', 404);
    }

    return success(res, user);
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { email } = req.body;

    if (email === undefined) {
      return error(res, 'VALIDATION_ERROR', 'No valid fields to update');
    }

    if (typeof email !== 'string' || !email.trim()) {
      return error(res, 'VALIDATION_ERROR', 'Email must be a non-empty string');
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return error(res, 'VALIDATION_ERROR', 'Invalid email format');
    }

    const service = getService(req.app.get('prisma'));
    const user = await service.updateProfile(req.user.userId, { email });

    return success(res, user);
  } catch (err) {
    if (err.code === 'P2002') {
      return error(res, 'CONFLICT', 'Email already in use', 409);
    }
    next(err);
  }
}

async function deleteAccount(req, res, next) {
  try {
    const service = getService(req.app.get('prisma'));
    await service.deleteAccount(req.user.userId);

    return success(res, { message: 'Account deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = { getProfile, updateProfile, deleteAccount };
```

## `server/src/modules/users/users.router.js`
```javascript
const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const controller = require('./users.controller');

router.get('/me', authenticate, controller.getProfile);
router.patch('/me', authenticate, controller.updateProfile);
router.delete('/me', authenticate, controller.deleteAccount);

module.exports = router;
```

## `server/src/utils/sanitize.js`
```javascript
const { JSDOM } = require('jsdom');
const DOMPurify = require('dompurify');

const window = new JSDOM('').window;
const purify = DOMPurify(window);

function sanitizeText(input) {
  if (typeof input !== 'string') return '';
  return purify.sanitize(input, { ALLOWED_TAGS: [] });
}

module.exports = { sanitizeText };
```

## `server/src/utils/responses.js`
```javascript
function success(res, data, statusCode = 200) {
  return res.status(statusCode).json(data);
}

function error(res, errorCode, message, statusCode = 400, details = null) {
  const body = { error: errorCode, message };
  if (details) body.details = details;
  return res.status(statusCode).json(body);
}

module.exports = { success, error };
```

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const Sentry = require('@sentry/node');
const config = require('./config');
const errorHandler = require('./middleware/errorHandler');
const createAuthRouter = require('./modules/auth/auth.router');
const { PrismaClient } = require('@prisma/client');

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
  });
}

const prisma = new PrismaClient();
const app = express();

// Request logging. Without this, Railway's logs show the startup banner and nothing else —
// there is no way to tell an outage from an absence of visitors, or to see a 403 storm.
if (config.env !== 'test') {
  app.use(morgan(config.env === 'production' ? 'combined' : 'dev'));
}

// Security headers
app.use(helmet());

// CORS — explicit origin, credentials enabled for httpOnly cookies
const allowedOrigins = [config.clientUrl.replace(/\/+$/, '')];
// Also allow www variant if using a custom domain
const baseUrl = config.clientUrl.replace(/\/+$/, '');
if (baseUrl.startsWith('https://') && !baseUrl.includes('localhost')) {
  const host = baseUrl.replace('https://', '');
  if (host.startsWith('www.')) {
    allowedOrigins.push(`https://${host.slice(4)}`);
  } else {
    allowedOrigins.push(`https://www.${host}`);
  }
}
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body parsing with size limit (100KB)
app.use(express.json({ limit: '100kb' }));

// Cookie parser for httpOnly refresh token cookies
app.use(cookieParser());

// Make prisma accessible via req.app.get('prisma')
app.set('prisma', prisma);

// Trust Railway reverse proxy
app.set('trust proxy', 1);

// Which build is actually running.
//
// /api/health returns the same body for every deploy, so it cannot answer "did my change go
// live?" — the only way to tell was to watch the Railway dashboard or probe an endpoint the new
// build happened to add. Railway injects these on any GitHub-triggered deployment; locally they
// are simply absent, which is itself informative.
//
// Only the short SHA is published. It identifies the build without exposing anything the commit
// does not already say, and the deployment id is a Railway-internal handle that is useless to
// anyone outside the account.
const BUILD = {
  commit: (process.env.RAILWAY_GIT_COMMIT_SHA || '').slice(0, 7) || 'unknown',
  branch: process.env.RAILWAY_GIT_BRANCH || 'unknown',
  // Fixed at process start: this is when the running build booted, not when the request arrived.
  startedAt: new Date().toISOString(),
};

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      commit: BUILD.commit,
      branch: BUILD.branch,
      startedAt: BUILD.startedAt,
      uptimeSeconds: Math.round(process.uptime()),
    });
  } catch {
    // Still report the build on failure — knowing *which* build is unhealthy is the useful part.
    res.status(503).json({ status: 'error', commit: BUILD.commit });
  }
});

// --- Route mounts ---
app.use('/api/auth', createAuthRouter(prisma));

const scanRouter = require('./modules/scanner/scanner.router');
const scansRouter = require('./modules/scanner/scans.router');
const usersRouter = require('./modules/users/users.router');

const { getSharedScan } = require('./modules/scanner/scanner.controller');

const sharedScanLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => req.ip,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/scan', scanRouter);
app.use('/api/scans', scansRouter);
app.use('/api/users', usersRouter);
app.get('/api/shared/:token', sharedScanLimiter, getSharedScan);

// Global error handler
app.use(errorHandler);

// Signal handling lives in index.js so the HTTP server drains before Prisma disconnects.

module.exports = { app, prisma };

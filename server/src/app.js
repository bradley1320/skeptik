const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const Sentry = require('@sentry/node');
const config = require('./config');
const errorHandler = require('./middleware/errorHandler');
const createAuthRouter = require('./modules/auth/auth.router');
const webhookRouter = require('./modules/payments/payments.webhook');
const { PrismaClient } = require('@prisma/client');

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
  });
}

const prisma = new PrismaClient();
const app = express();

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

// Stripe webhook needs raw body — must be mounted BEFORE express.json()
app.use('/api/webhooks/stripe', webhookRouter);

// Body parsing with size limit (100KB)
app.use(express.json({ limit: '100kb' }));

// Cookie parser for httpOnly refresh token cookies
app.use(cookieParser());

// Make prisma accessible via req.app.get('prisma')
app.set('prisma', prisma);

// Trust Railway reverse proxy
app.set('trust proxy', 1);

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
const adminRouter = require('./modules/admin/admin.router');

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
app.use('/api/payments', paymentsRouter);
app.use('/api/admin', adminRouter);
app.get('/api/shared/:token', sharedScanLimiter, getSharedScan);

// Global error handler
app.use(errorHandler);

// Graceful shutdown — close Prisma connection pool
async function shutdown() {
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = { app, prisma };

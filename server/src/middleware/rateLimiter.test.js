// ── Mocks must be set up before any imports ─────────────────────────────────
const mockPrisma = {
  user: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), update: jest.fn() },
  refreshToken: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
  scan: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn() },
  $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$12$hashedpassword'),
  compare: jest.fn(),
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../config');

config.jwt.accessSecret = 'test-access-secret';
config.jwt.refreshSecret = 'test-refresh-secret';

const { freeTierLimiter, scanRateLimiter } = require('./rateLimiter');

// Build a minimal Express app to test rate limiting in isolation
const express = require('express');

function makeToken(payload = { userId: 'test-user-id', email: 'test@test.com', tier: 'FREE' }) {
  return jwt.sign(payload, config.jwt.accessSecret, { expiresIn: '15m' });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('freeTierLimiter', () => {
  let testApp;

  beforeEach(() => {
    testApp = express();
    testApp.use(express.json());
    testApp.set('prisma', mockPrisma);

    const middleware = freeTierLimiter();

    testApp.post('/test', (req, res, next) => {
      // Simulate an authenticated FREE user
      req.user = { userId: 'free-user-id', email: 'free@test.com', tier: 'FREE' };
      next();
    }, middleware, (req, res) => {
      res.json({ ok: true });
    });
  });

  test('allows requests when under limit', async () => {
    mockPrisma.scan.count.mockResolvedValue(3);

    const res = await request(testApp).post('/test').send({});
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  test('returns 429 MONTHLY_LIMIT_REACHED when free user hits 10 text scans', async () => {
    mockPrisma.scan.count.mockResolvedValue(10);

    const res = await request(testApp).post('/test').send({});
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('MONTHLY_LIMIT_REACHED');
    expect(res.body.upgradeUrl).toBe('/pricing');
  });

  test('returns 429 MONTHLY_LIMIT_REACHED when free user hits 3 URL scans', async () => {
    mockPrisma.scan.count.mockResolvedValue(3);

    const res = await request(testApp).post('/test').send({ url: 'https://example.com/job' });
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('MONTHLY_LIMIT_REACHED');
    expect(res.body.upgradeUrl).toBe('/pricing');
  });

  test('skips limit for PRO users', async () => {
    const proApp = express();
    proApp.use(express.json());
    proApp.set('prisma', mockPrisma);

    const middleware = freeTierLimiter();

    proApp.post('/test', (req, res, next) => {
      req.user = { userId: 'pro-user-id', email: 'pro@test.com', tier: 'PRO' };
      next();
    }, middleware, (req, res) => {
      res.json({ ok: true });
    });

    const res = await request(proApp).post('/test').send({});
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    // scan.count should NOT have been called for PRO user
    expect(mockPrisma.scan.count).not.toHaveBeenCalled();
  });
});

describe('scanRateLimiter', () => {
  test('PRO user is not rate limited', async () => {
    const testApp = express();
    testApp.use(express.json());

    testApp.set('prisma', mockPrisma);

    const middleware = scanRateLimiter();

    testApp.post('/test', (req, res, next) => {
      req.user = { userId: 'pro-user-id', email: 'pro@test.com', tier: 'PRO' };
      next();
    }, middleware, (req, res) => {
      res.json({ ok: true });
    });

    const res = await request(testApp).post('/test').send({});
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  test('FREE user gets routed to freeTierLimiter', async () => {
    const testApp = express();
    testApp.use(express.json());

    testApp.set('prisma', mockPrisma);

    const middleware = scanRateLimiter();

    testApp.post('/test', (req, res, next) => {
      req.user = { userId: 'free-user-id', email: 'free@test.com', tier: 'FREE' };
      next();
    }, middleware, (req, res) => {
      res.json({ ok: true });
    });

    // Under limit
    mockPrisma.scan.count.mockResolvedValue(2);
    const res1 = await request(testApp).post('/test').send({});
    expect(res1.status).toBe(200);

    // At text limit (10)
    mockPrisma.scan.count.mockResolvedValue(10);
    const res2 = await request(testApp).post('/test').send({});
    expect(res2.status).toBe(429);
    expect(res2.body.error).toBe('MONTHLY_LIMIT_REACHED');
  });

  test('anonymous user gets routed to anonymousLimiter', async () => {
    const testApp = express();
    testApp.use(express.json());

    testApp.set('prisma', mockPrisma);

    const middleware = scanRateLimiter();

    testApp.post('/test', (req, res, next) => {
      // No req.user = anonymous
      next();
    }, middleware, (req, res) => {
      res.json({ ok: true });
    });

    // First 3 requests should succeed
    for (let i = 0; i < 3; i++) {
      const res = await request(testApp).post('/test').send({});
      expect(res.status).toBe(200);
    }

    // 4th request should be rate limited
    const res = await request(testApp).post('/test').send({});
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('RATE_LIMITED');
  });
});

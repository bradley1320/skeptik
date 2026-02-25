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

const { scanRateLimiter } = require('./rateLimiter');

const express = require('express');

function makeToken(payload = { userId: 'test-user-id', email: 'test@test.com' }) {
  return jwt.sign(payload, config.jwt.accessSecret, { expiresIn: '15m' });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('scanRateLimiter', () => {
  let testApp;

  beforeEach(() => {
    testApp = express();
    testApp.use(express.json());
    testApp.set('prisma', mockPrisma);

    const middleware = scanRateLimiter();

    testApp.post('/test', (req, res, next) => {
      req.user = { userId: 'test-user-id', email: 'test@test.com' };
      next();
    }, middleware, (req, res) => {
      res.json({ ok: true });
    });
  });

  test('allows requests when under daily limit', async () => {
    mockPrisma.scan.count.mockResolvedValue(3);

    const res = await request(testApp).post('/test').send({});
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  test('returns 429 DAILY_LIMIT_REACHED when user hits 25 scans', async () => {
    mockPrisma.scan.count.mockResolvedValue(25);

    const res = await request(testApp).post('/test').send({});
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('DAILY_LIMIT_REACHED');
    expect(res.body.message).toMatch(/25 scans/);
    expect(res.body.message).toMatch(/midnight UTC/);
  });

  test('allows request at 24 scans (under limit)', async () => {
    mockPrisma.scan.count.mockResolvedValue(24);

    const res = await request(testApp).post('/test').send({});
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});

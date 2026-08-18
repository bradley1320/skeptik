// ── Mocks must be set up before any imports ─────────────────────────────────
const mockPrisma = {
  user: { findUnique: jest.fn() },
  $queryRaw: jest.fn(),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('bcrypt', () => ({ hash: jest.fn(), compare: jest.fn() }));

const request = require('supertest');
const config = require('./config');

config.jwt.accessSecret = 'test-access-secret';
config.jwt.refreshSecret = 'test-refresh-secret';

// The build info is read once at module load, so the environment has to be set before the app is
// required — which is also exactly how it behaves in production.
process.env.RAILWAY_GIT_COMMIT_SHA = 'abcdef1234567890abcdef1234567890abcdef12';
process.env.RAILWAY_GIT_BRANCH = 'master';

const { app } = require('./app');

describe('GET /api/health', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // The whole point: this endpoint used to return an identical body for every deploy, so it
  // could not answer "is my change live?".
  test('reports which build is running', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([{ 1: 1 }]);

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.commit).toBe('abcdef1');
    expect(res.body.branch).toBe('master');
    expect(typeof res.body.uptimeSeconds).toBe('number');
    expect(Date.parse(res.body.startedAt)).not.toBeNaN();
  });

  // A full SHA is not a secret, but there is no reason to publish more than identifies the build.
  test('publishes only the short commit, never the full sha', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([{ 1: 1 }]);

    const res = await request(app).get('/api/health');

    expect(res.body.commit).toHaveLength(7);
    expect(JSON.stringify(res.body)).not.toContain('abcdef1234567890');
  });

  test('still names the build when the database is unreachable', async () => {
    mockPrisma.$queryRaw.mockRejectedValue(new Error('connection refused'));

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('error');
    // Knowing which build is the unhealthy one is the useful part.
    expect(res.body.commit).toBe('abcdef1');
  });

  test('does not leak the deployment id or anything else Railway injects', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([{ 1: 1 }]);

    const res = await request(app).get('/api/health');

    expect(Object.keys(res.body).sort()).toEqual(
      ['branch', 'commit', 'startedAt', 'status', 'uptimeSeconds'].sort()
    );
  });
});

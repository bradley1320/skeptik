// ── Mocks must be set up before any imports ─────────────────────────────────
const mockPrisma = {
  user: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  refreshToken: { create: jest.fn(), deleteMany: jest.fn() },
  trustedDevice: { deleteMany: jest.fn() },
  $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
  $transaction: jest.fn(async (arg) => {
    if (typeof arg === 'function') return arg(mockPrisma);
    return Promise.all(arg);
  }),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

const mockVerifyIdToken = jest.fn();
jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn(() => ({ verifyIdToken: mockVerifyIdToken })),
}));

jest.mock('../../services/email', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
}));

const request = require('supertest');
const config = require('../../config');

config.jwt.accessSecret = 'test-access-secret';
config.jwt.refreshSecret = 'test-refresh-secret';
// Must be set before app (and therefore auth.service) is required — the OAuth2Client is
// constructed at module load and stays null without it.
config.google.clientId = 'test-google-client-id';

const { app } = require('../../app');

function ticketWith(payload) {
  return { getPayload: () => payload };
}

describe('POST /api/auth/google', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'google-user-id',
      email: 'someone@gmail.com',
      emailVerified: true,
      authProvider: 'GOOGLE',
      createdAt: new Date(),
    });
    mockPrisma.refreshToken.create.mockResolvedValue({});
  });

  it('signs in a Google account whose email is verified', async () => {
    mockVerifyIdToken.mockResolvedValue(
      ticketWith({ email: 'someone@gmail.com', email_verified: true })
    );

    const res = await request(app).post('/api/auth/google').send({ credential: 'valid-token' });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.create).toHaveBeenCalled();
  });

  // Google issues tokens for addresses the user has not proven they own. Accepting one would
  // create an emailVerified account that bypasses requireVerified, and could merge two people
  // into a single account — which shares scan history between them.
  it('rejects a Google account whose email is not verified', async () => {
    mockVerifyIdToken.mockResolvedValue(
      ticketWith({ email: 'attacker@gmail.com', email_verified: false })
    );

    const res = await request(app).post('/api/auth/google').send({ credential: 'unverified-token' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('INVALID_GOOGLE_TOKEN');
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects a payload with no email_verified claim at all', async () => {
    mockVerifyIdToken.mockResolvedValue(ticketWith({ email: 'someone@gmail.com' }));

    const res = await request(app).post('/api/auth/google').send({ credential: 'legacy-token' });

    expect(res.status).toBe(401);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it('refuses to merge a Google sign-in into an existing password account', async () => {
    mockVerifyIdToken.mockResolvedValue(
      ticketWith({ email: 'existing@gmail.com', email_verified: true })
    );
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'local-user-id',
      email: 'existing@gmail.com',
      authProvider: 'LOCAL',
    });

    const res = await request(app).post('/api/auth/google').send({ credential: 'valid-token' });

    expect(res.status).toBe(409);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });
});

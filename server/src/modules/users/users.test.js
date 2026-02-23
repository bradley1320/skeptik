// ── Mocks must be set up before any imports ─────────────────────────────────
const mockPrisma = {
  user: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), update: jest.fn() },
  refreshToken: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
  trustedDevice: { deleteMany: jest.fn() },
  scan: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn() },
  $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$12$hashedpassword'),
  compare: jest.fn().mockResolvedValue(false),
}));

jest.mock('../../services/email', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  sendSubscriptionChangeEmail: jest.fn().mockResolvedValue(undefined),
}));

const bcrypt = require('bcrypt');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../../config');

config.jwt.accessSecret = 'test-access-secret';
config.jwt.refreshSecret = 'test-refresh-secret';

const { app } = require('../../app');

function makeToken(payload = { userId: 'test-user-id', email: 'test@test.com', tier: 'FREE' }) {
  return jwt.sign(payload, config.jwt.accessSecret, { expiresIn: '15m' });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('GET /api/users/me', () => {
  test('returns user profile (200)', async () => {
    const token = makeToken();
    const user = {
      id: 'test-user-id',
      email: 'test@test.com',
      tier: 'FREE',
      stripeCustomerId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    mockPrisma.user.findUnique.mockResolvedValue(user);

    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe('test-user-id');
    expect(res.body.email).toBe('test@test.com');
    expect(res.body.tier).toBe('FREE');
  });

  test('returns 401 without auth', async () => {
    const res = await request(app).get('/api/users/me');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });
});

describe('PATCH /api/users/me', () => {
  test('updates email (200)', async () => {
    const token = makeToken();
    const currentUser = {
      id: 'test-user-id',
      email: 'test@test.com',
      tier: 'FREE',
      authProvider: 'LOCAL',
      passwordHash: '$2b$12$hashedpassword',
      stripeCustomerId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const updatedUser = {
      ...currentUser,
      email: 'updated@test.com',
    };

    mockPrisma.user.findUnique.mockResolvedValue(currentUser);
    mockPrisma.user.update.mockResolvedValue(updatedUser);

    const bcrypt = require('bcrypt');
    bcrypt.compare.mockResolvedValue(true);

    const res = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'updated@test.com', currentPassword: 'ValidPass123!' });

    expect(res.status).toBe(200);
    expect(res.body.email).toBe('updated@test.com');
  });

  test('returns 401 without auth', async () => {
    const res = await request(app)
      .patch('/api/users/me')
      .send({ email: 'updated@test.com' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });
});

describe('POST /api/users/me/password', () => {
  test('changes password successfully (200)', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      passwordHash: '$2b$12$existinghash',
    });
    bcrypt.compare.mockResolvedValue(true);
    mockPrisma.user.update.mockResolvedValue({});
    mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 2 });
    mockPrisma.trustedDevice.deleteMany.mockResolvedValue({ count: 0 });

    const res = await request(app)
      .post('/api/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'OldPass1!', newPassword: 'NewPass1!' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Password changed successfully.');
    expect(bcrypt.compare).toHaveBeenCalledWith('OldPass1!', '$2b$12$existinghash');
    expect(bcrypt.hash).toHaveBeenCalledWith('NewPass1!', 12);
    expect(mockPrisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'test-user-id' },
    });
  });

  test('returns 403 for wrong current password', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      passwordHash: '$2b$12$existinghash',
    });
    bcrypt.compare.mockResolvedValue(false);

    const res = await request(app)
      .post('/api/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'WrongPass1!', newPassword: 'NewPass1!' });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('INCORRECT_PASSWORD');
  });

  test('returns 400 for weak new password', async () => {
    const token = makeToken();

    const res = await request(app)
      .post('/api/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'OldPass1!', newPassword: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  test('returns 400 when new password matches current password', async () => {
    const token = makeToken();

    const res = await request(app)
      .post('/api/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'SamePass1!', newPassword: 'SamePass1!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/different/);
  });

  test('returns 400 for missing fields', async () => {
    const token = makeToken();

    const res = await request(app)
      .post('/api/users/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  test('returns 401 without auth', async () => {
    const res = await request(app)
      .post('/api/users/me/password')
      .send({ currentPassword: 'OldPass1!', newPassword: 'NewPass1!' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });
});

describe('DELETE /api/users/me', () => {
  test('deletes account (200)', async () => {
    const token = makeToken();
    mockPrisma.user.delete.mockResolvedValue({});

    const res = await request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Account deleted successfully');
  });

  test('returns 401 without auth', async () => {
    const res = await request(app).delete('/api/users/me');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });
});

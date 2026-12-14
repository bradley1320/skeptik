// ── Mocks must be set up before any imports ─────────────────────────────────
const mockPrisma = {
  user: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), update: jest.fn() },
  refreshToken: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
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
}));

const bcrypt = require('bcrypt');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../../config');

config.jwt.accessSecret = 'test-access-secret';
config.jwt.refreshSecret = 'test-refresh-secret';

const { app } = require('../../app');

function makeToken(payload = { userId: 'test-user-id', email: 'test@test.com' }) {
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
      authProvider: 'LOCAL',
      passwordHash: '$2b$12$hashedpassword',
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
    expect(res.body.message).toBe('Password changed. Every other device has been signed out.');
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
  const localUser = {
    id: 'test-user-id',
    email: 'test@test.com',
    authProvider: 'LOCAL',
    passwordHash: '$2b$12$hashedpassword',
  };

  test('deletes account with the correct password (200)', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue(localUser);
    bcrypt.compare.mockResolvedValue(true);
    mockPrisma.user.delete.mockResolvedValue({});

    const res = await request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'CorrectPass1!' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Account deleted successfully');
    expect(mockPrisma.user.delete).toHaveBeenCalled();
  });

  // Deletion cascades to every scan, session and trusted device and cannot be undone.
  // Changing a password already required re-authentication; this did not.
  test('refuses to delete without a password (400)', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue(localUser);

    const res = await request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('PASSWORD_REQUIRED');
    expect(mockPrisma.user.delete).not.toHaveBeenCalled();
  });

  test('refuses to delete with an incorrect password (403)', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue(localUser);
    bcrypt.compare.mockResolvedValue(false);

    const res = await request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'WrongPass1!' });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('INCORRECT_PASSWORD');
    expect(mockPrisma.user.delete).not.toHaveBeenCalled();
  });

  // Google accounts have a NULL passwordHash, so they confirm by typing their address.
  test('deletes a Google account when the typed email matches (200)', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@test.com',
      authProvider: 'GOOGLE',
      passwordHash: null,
    });
    mockPrisma.user.delete.mockResolvedValue({});

    const res = await request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmEmail: 'TEST@test.com' });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.delete).toHaveBeenCalled();
  });

  test('refuses a Google account when the typed email does not match (400)', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@test.com',
      authProvider: 'GOOGLE',
      passwordHash: null,
    });

    const res = await request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ confirmEmail: 'someone-else@test.com' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('CONFIRMATION_REQUIRED');
    expect(mockPrisma.user.delete).not.toHaveBeenCalled();
  });

  test('returns 401 without auth', async () => {
    const res = await request(app).delete('/api/users/me');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });
});

// Expired refresh tokens are only deleted when presented, so a closed browser stayed listed as an
// active session forever.
describe('GET /api/users/me/sessions', () => {
  test('lists only sessions that have not expired', async () => {
    mockPrisma.refreshToken.findMany.mockResolvedValue([]);

    const res = await request(app).get('/api/users/me/sessions').set('Authorization', `Bearer ${makeToken()}`);

    expect(res.status).toBe(200);
    const { where } = mockPrisma.refreshToken.findMany.mock.calls[0][0];
    expect(where.userId).toBe('test-user-id');
    expect(where.expiresAt.gt).toBeInstanceOf(Date);
  });
});

// Changing the password deleted every refresh token, including the one in this browser, so the
// person who made the change was signed out silently at the next refresh, right after the page
// said it had succeeded. Every other session goes; this one stays.
describe('POST /api/users/me/password keeps the current session', () => {
  test('signs out every session except the one making the change', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'test-user-id', passwordHash: '$2b$12$existinghash' });
    bcrypt.compare.mockResolvedValue(true);
    mockPrisma.user.update.mockResolvedValue({});
    mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 2 });
    mockPrisma.trustedDevice.deleteMany.mockResolvedValue({ count: 0 });

    const res = await request(app)
      .post('/api/users/me/password')
      .set('Authorization', `Bearer ${makeToken()}`)
      .set('Cookie', ['refreshToken=this-browsers-token'])
      .send({ currentPassword: 'OldPass1!', newPassword: 'NewPass1!' });

    expect(res.status).toBe(200);
    expect(mockPrisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'test-user-id', token: { not: 'this-browsers-token' } },
    });
  });
});

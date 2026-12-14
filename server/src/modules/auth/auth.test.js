// ── Mocks must be set up before any imports ─────────────────────────────────
const mockPrisma = {
  user: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), update: jest.fn() },
  refreshToken: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), deleteMany: jest.fn(), update: jest.fn() },
  trustedDevice: { deleteMany: jest.fn() },
  scan: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn() },
  $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
  $transaction: jest.fn(async (arg) => {
    if (typeof arg === 'function') return arg(mockPrisma);
    return Promise.all(arg);
  }),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$12$hashedpassword'),
  compare: jest.fn(),
}));

jest.mock('../../services/email', () => ({
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
}));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const config = require('../../config');

// Force config secrets for tests
config.jwt.accessSecret = 'test-access-secret';
config.jwt.refreshSecret = 'test-refresh-secret';

const { app } = require('../../app');
const AuthService = require('./auth.service');

function makeToken(payload = { userId: 'test-user-id', email: 'test@test.com' }) {
  return jwt.sign(payload, config.jwt.accessSecret, { expiresIn: '15m' });
}

function makeRefreshToken(payload = { userId: 'test-user-id', tokenId: 'token-id-1' }) {
  return jwt.sign(payload, config.jwt.refreshSecret, { expiresIn: '7d' });
}

beforeEach(() => {
  jest.clearAllMocks();
  // clearAllMocks resets calls but keeps implementations, so give the rotation delete a default
  // here: without it the happy path destructures a count from undefined, and a test that
  // simulates losing the race would leak count:0 into every test after it.
  mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });
  // The rotation grace window is module state, so clear it or one test's rotation rescues another's.
  AuthService._clearRotationGrace();
});

describe('POST /api/auth/register', () => {
  test('creates user and returns verification message (201)', async () => {
    const createdUser = {
      id: 'new-user-id',
      email: 'new@test.com',
      emailVerified: false,
      passwordHash: '$2b$12$hashedpassword',
      createdAt: new Date().toISOString(),
    };

    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue(createdUser);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'new@test.com', password: 'Password123!' });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('message');
    expect(res.body.email).toBe('new@test.com');
    // Should NOT return tokens — user must verify email first
    expect(res.body).not.toHaveProperty('accessToken');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('rejects duplicate email (409 EMAIL_EXISTS)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'existing', email: 'dup@test.com' });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'dup@test.com', password: 'Password123!' });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('EMAIL_EXISTS');
  });

  test('rejects password without a number (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'new@test.com', password: 'Password!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/number/);
  });

  test('rejects password without a special character (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'new@test.com', password: 'Password123' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/special character/);
  });

  test('rejects password that is too short (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'new@test.com', password: 'Pw1!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/8 characters/);
  });

  test('rejects password without a lowercase letter (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'new@test.com', password: 'PASSWORD1!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/lowercase/);
  });

  test('rejects password without an uppercase letter (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'new@test.com', password: 'password1!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/uppercase/);
  });

  // The client mirrors this character class in client/src/utils/password.js. A tilde is NOT in
  // it, on either side. If this test and its twin in password.test.js ever disagree, the signup
  // form will show every requirement met and then take a 400 — the exact bug the mirror prevents.
  test('does not treat a tilde as a special character (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'new@test.com', password: 'Password1~' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/special character/);
  });

  test('rejects missing email or password (400)', async () => {
    const res1 = await request(app)
      .post('/api/auth/register')
      .send({ password: 'Password123!' });

    expect(res1.status).toBe(400);
    expect(res1.body.error).toBe('VALIDATION_ERROR');

    const res2 = await request(app)
      .post('/api/auth/register')
      .send({ email: 'test@test.com' });

    expect(res2.status).toBe(400);
    expect(res2.body.error).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/auth/login', () => {
  test('returns tokens for valid credentials (200)', async () => {
    const user = {
      id: 'user-id-1',
      email: 'login@test.com',
      emailVerified: true,
      passwordHash: '$2b$12$hashedpassword',
      createdAt: new Date().toISOString(),
    };

    mockPrisma.user.findUnique.mockResolvedValue(user);
    bcrypt.compare.mockResolvedValue(true);

    const refreshTokenRecord = { id: 'rt-id-2', token: 'placeholder', userId: user.id };
    mockPrisma.refreshToken.create.mockResolvedValue(refreshTokenRecord);
    mockPrisma.refreshToken.update.mockResolvedValue({ ...refreshTokenRecord, token: 'signed-token' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@test.com', password: 'Password123!' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('user');
    expect(res.headers['set-cookie']).toBeDefined();
  });

  test('rejects unverified email (403 EMAIL_NOT_VERIFIED)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-id-1',
      email: 'login@test.com',
      emailVerified: false,
      passwordHash: '$2b$12$hashedpassword',
    });
    bcrypt.compare.mockResolvedValue(true);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@test.com', password: 'Password123!' });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('EMAIL_NOT_VERIFIED');
  });

  test('rejects invalid credentials (401 INVALID_CREDENTIALS)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-id-1',
      email: 'login@test.com',
      passwordHash: '$2b$12$hashedpassword',
    });
    bcrypt.compare.mockResolvedValue(false);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'login@test.com', password: 'WrongPass!' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('INVALID_CREDENTIALS');
  });
});

describe('POST /api/auth/refresh', () => {
  test('returns new access token with valid refresh cookie (200)', async () => {
    const refreshToken = makeRefreshToken();
    const record = {
      id: 'token-id-1',
      token: refreshToken,
      userId: 'test-user-id',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    };

    mockPrisma.refreshToken.findUnique.mockResolvedValue(record);
    mockPrisma.refreshToken.delete.mockResolvedValue(record);
    mockPrisma.refreshToken.create.mockResolvedValue({
      id: 'new-token-id',
      userId: 'test-user-id',
      token: 'placeholder',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    mockPrisma.refreshToken.update.mockResolvedValue({});
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@test.com',
    });

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`refreshToken=${refreshToken}`]);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('accessToken');
  });

  // token is @unique. Creating every rotated row as the literal 'placeholder' made two users who
  // refreshed at the same moment collide (P2002, a 409 that signs the loser out), and a crash
  // before the follow-up update left a row that broke every later rotation.
  test('creates the rotated row with its real token, in one write', async () => {
    const refreshToken = makeRefreshToken();
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'token-id-1', token: refreshToken, userId: 'test-user-id',
      expiresAt: new Date(Date.now() + 86400000),
    });
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'test-user-id', email: 'test@test.com' });
    mockPrisma.refreshToken.create.mockResolvedValue({});

    const res = await request(app).post('/api/auth/refresh').set('Cookie', [`refreshToken=${refreshToken}`]);

    expect(res.status).toBe(200);
    const { data } = mockPrisma.refreshToken.create.mock.calls.at(-1)[0];
    expect(data.token).not.toBe('placeholder');
    const issued = res.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(issued).toContain(`refreshToken=${data.token}`);
    expect(mockPrisma.refreshToken.update).not.toHaveBeenCalled();
  });

  test('rejects invalid refresh token (401)', async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=invalid-token']);

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('INVALID_TOKEN');
  });

  // Double-clicking reload cancels the first navigation, so its response — carrying the rotated
  // cookie — is discarded while the rotation itself already happened. The browser is left holding
  // a token we deleted, and without a grace window every later request fails: the retry, the next
  // load, and every load after a browser restart, because the dead cookie lives for seven days.
  test('accepts a token whose replacement never reached the browser', async () => {
    const token = makeRefreshToken();
    const record = {
      id: 'token-id-1', token, userId: 'test-user-id',
      expiresAt: new Date(Date.now() + 86400000),
    };
    mockPrisma.refreshToken.findUnique.mockResolvedValue(record);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id', email: 'test@test.com', emailVerified: true,
    });
    mockPrisma.refreshToken.create.mockResolvedValue({ id: 'token-id-2' });
    mockPrisma.refreshToken.update.mockResolvedValue({ id: 'token-id-2' });

    const first = await request(app).post('/api/auth/refresh').set('Cookie', [`refreshToken=${token}`]);
    expect(first.status).toBe(200);

    // The row is gone now, exactly as it would be for a browser still holding the old cookie.
    mockPrisma.refreshToken.findUnique.mockResolvedValue(null);

    const again = await request(app).post('/api/auth/refresh').set('Cookie', [`refreshToken=${token}`]);
    expect(again.status).toBe(200);
    expect(again.body).toHaveProperty('accessToken');
    // Same replacement handed back, so the browser converges on one valid token.
    expect(again.headers['set-cookie']).toBeDefined();
  });

  test('still rejects a token that was never issued', async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=never-issued-by-us']);

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('INVALID_TOKEN');
  });

  // Two requests carrying the same cookie can both pass the lookup; only one can win the delete.
  // The loser used to surface Prisma's P2025 as a 404 NOT_FOUND — a database detail escaping a
  // public endpoint, and a code the client does not retry, so a burst of reloads signed the user
  // out. It must report the same thing as any other lost race.
  test('reports a lost rotation race as INVALID_TOKEN, not a 404', async () => {
    const token = makeRefreshToken();
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'token-id-1',
      token,
      userId: 'test-user-id',
      expiresAt: new Date(Date.now() + 86400000),
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id', email: 'test@test.com', emailVerified: true,
    });
    // Another request got there first.
    mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 0 });

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [`refreshToken=${token}`]);

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('INVALID_TOKEN');
    expect(mockPrisma.refreshToken.create).not.toHaveBeenCalled();
  });

  // The client uses these two codes to decide whether to stop trying. "No cookie" is proof there
  // is no session; "cookie rejected" is not — rotation means a page load can lose a race and hold
  // a token the winner just deleted, while the session is perfectly alive.
  test('distinguishes no cookie at all from a rejected token', async () => {
    const noCookie = await request(app).post('/api/auth/refresh');
    expect(noCookie.status).toBe(401);
    expect(noCookie.body.error).toBe('NO_SESSION');

    mockPrisma.refreshToken.findUnique.mockResolvedValue(null);
    const rejected = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', ['refreshToken=a-token-that-was-just-rotated-away']);
    expect(rejected.status).toBe(401);
    expect(rejected.body.error).toBe('INVALID_TOKEN');
  });
});

describe('POST /api/auth/logout', () => {
  test('clears refresh token cookie and deletes DB record (200)', async () => {
    const token = makeToken();
    mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', ['refreshToken=some-token']);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Logged out successfully');
    // Check cookie is cleared
    const cookies = res.headers['set-cookie'];
    if (cookies) {
      const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
      if (refreshCookie) {
        expect(refreshCookie).toMatch(/refreshToken=;|refreshToken=$/);
      }
    }
  });

  // Logout used to clear this too, which made "remember this device for 30 days" last only
  // until the next logout — the one moment it is supposed to cover. Keeping it is safe because
  // revocation is server-side: password change, 2FA disable, session revocation and password
  // reset all delete the trustedDevice rows, and login re-checks hash, owner and expiry.
  test('leaves the trusted-device cookie intact so 2FA is not re-prompted', async () => {
    const token = makeToken();
    mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', ['refreshToken=some-token', 'trustedDevice=device-token']);

    expect(res.status).toBe(200);
    const cleared = (res.headers['set-cookie'] || []).filter((c) => c.startsWith('trustedDevice='));
    expect(cleared).toEqual([]);
  });
});

describe('GET /api/auth/verify-email', () => {
  test('verifies email with valid token (200)', async () => {
    const crypto = require('crypto');
    const rawToken = 'a'.repeat(64); // simulate hex token
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-id-1',
      email: 'test@test.com',
      emailVerified: false,
      verifyToken: hashedToken,
      verifyTokenExp: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    mockPrisma.user.update.mockResolvedValue({});

    const res = await request(app)
      .get(`/api/auth/verify-email?token=${rawToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Email verified successfully');
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-id-1' },
      data: { emailVerified: true, verifyToken: null, verifyTokenExp: null },
    });
  });

  test('rejects missing token (400)', async () => {
    const res = await request(app).get('/api/auth/verify-email');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  test('rejects invalid token (400)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app).get('/api/auth/verify-email?token=bad-token');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_TOKEN');
  });

  test('rejects expired token (400)', async () => {
    const crypto = require('crypto');
    const rawToken = 'b'.repeat(64);
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-id-2',
      email: 'expired@test.com',
      emailVerified: false,
      verifyToken: hashedToken,
      verifyTokenExp: new Date(Date.now() - 1000), // expired
    });

    const res = await request(app).get(`/api/auth/verify-email?token=${rawToken}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('TOKEN_EXPIRED');
  });
});

describe('POST /api/auth/resend-verification', () => {
  test('sends verification email for unverified user (200)', async () => {
    const token = makeToken();

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@test.com',
      emailVerified: false,
    });
    mockPrisma.user.update.mockResolvedValue({});

    const { sendVerificationEmail } = require('../../services/email');

    const res = await request(app)
      .post('/api/auth/resend-verification')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Verification email sent');
    expect(sendVerificationEmail).toHaveBeenCalled();
  });

  test('rejects already verified user (400)', async () => {
    const token = makeToken();

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@test.com',
      emailVerified: true,
    });

    const res = await request(app)
      .post('/api/auth/resend-verification')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('ALREADY_VERIFIED');
  });

  test('rejects unauthenticated request (401)', async () => {
    const res = await request(app).post('/api/auth/resend-verification');

    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/forgot-password', () => {
  test('returns success for valid email (200)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-id-1',
      email: 'test@test.com',
    });
    mockPrisma.user.update.mockResolvedValue({});

    const { sendPasswordResetEmail } = require('../../services/email');

    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'test@test.com' });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/password reset link/i);
    expect(sendPasswordResetEmail).toHaveBeenCalled();
  });

  test('returns success even for unknown email (200)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'unknown@test.com' });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/password reset link/i);
  });

  test('rejects missing email (400)', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/auth/reset-password', () => {
  test('resets password with valid token (200)', async () => {
    const crypto = require('crypto');
    const rawToken = 'c'.repeat(64);
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-id-1',
      email: 'test@test.com',
      resetToken: hashedToken,
      resetTokenExp: new Date(Date.now() + 60 * 60 * 1000),
    });
    mockPrisma.user.update.mockResolvedValue({});
    mockPrisma.refreshToken.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.trustedDevice.deleteMany.mockResolvedValue({ count: 0 });

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, password: 'NewPassword123!' });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/reset successfully/i);
    // emailVerified is set here deliberately: completing a reset proves mailbox ownership.
    // Without it, a user whose verification link expired can never log in again — login 403s
    // and the authenticated resend endpoint is unreachable without a token.
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-id-1' },
      data: {
        passwordHash: '$2b$12$hashedpassword',
        resetToken: null,
        resetTokenExp: null,
        emailVerified: true,
      },
    });
    expect(mockPrisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-id-1' },
    });
  });

  test('rejects expired token (400)', async () => {
    const crypto = require('crypto');
    const rawToken = 'd'.repeat(64);
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-id-2',
      email: 'expired@test.com',
      resetToken: hashedToken,
      resetTokenExp: new Date(Date.now() - 1000),
    });

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: rawToken, password: 'NewPassword123!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('TOKEN_EXPIRED');
  });

  test('rejects invalid token (400)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'bad-token', password: 'NewPassword123!' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_TOKEN');
  });

  test('rejects weak password (400)', async () => {
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'some-token', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/8 characters/);
  });
});

describe('POST /api/auth/resend-verification-public', () => {
  // The authenticated resend endpoint is unreachable for the people who need it: login
  // returns 403 for an unverified account, so they can never obtain the required token.
  test('sends a fresh link for an unverified account (200)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-unverified',
      email: 'stale@test.com',
      emailVerified: false,
      authProvider: 'LOCAL',
    });
    mockPrisma.user.update.mockResolvedValue({});

    const res = await request(app)
      .post('/api/auth/resend-verification-public')
      .send({ email: 'stale@test.com' });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalled();
  });

  test('reports success for an unknown email without touching the database', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/resend-verification-public')
      .send({ email: 'nobody@test.com' });

    // Generic success prevents using this endpoint to enumerate registered addresses.
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  test('does nothing for an already-verified account', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-verified',
      email: 'done@test.com',
      emailVerified: true,
      authProvider: 'LOCAL',
    });

    const res = await request(app)
      .post('/api/auth/resend-verification-public')
      .send({ email: 'done@test.com' });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  test('rejects a malformed email (400)', async () => {
    const res = await request(app)
      .post('/api/auth/resend-verification-public')
      .send({ email: 'not-an-email' });

    expect(res.status).toBe(400);
  });
});

// RFC 5322 allows an apostrophe in the local part, and real addresses use it. The browser's
// email field accepted it and the server answered "Invalid email format".
describe('email format', () => {
  test("accepts an address with an apostrophe (o'brien@example.com)", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'new-user-id', email: "o'brien@example.com", emailVerified: false, createdAt: new Date().toISOString(),
    });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: "o'brien@example.com", password: 'Password123!' });

    expect(res.status).toBe(201);
  });
});

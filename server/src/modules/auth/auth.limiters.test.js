// The auth limiters skip themselves under NODE_ENV=test, so they cannot be exercised through the
// real app. These drive them directly on a throwaway express app, the same way
// middleware/rateLimiter.test.js does, with `skipInTest: false` and a fresh store per test.

const request = require('supertest');
const express = require('express');
const { createAuthLimiters } = require('./auth.limiters');

// Mount one limiter and make the handler's status code controllable, since the whole point of
// skipSuccessfulRequests is that the outcome decides whether a request is counted.
function appWith(limiter, status = 200) {
  const app = express();
  app.use(express.json());
  app.set('trust proxy', 1);
  app.post('/test', limiter, (req, res) => res.status(status).json({ ok: status < 400 }));
  return app;
}

async function hit(app, times, ip = '203.0.113.1') {
  const results = [];
  for (let i = 0; i < times; i += 1) {
    results.push(await request(app).post('/test').set('X-Forwarded-For', ip).send({}));
  }
  return results;
}

let limiters;

beforeEach(() => {
  // A fresh set every test: each limiter gets its own MemoryStore, so the 15-minute window never
  // leaks from one test into the next.
  limiters = createAuthLimiters({ skipInTest: false });
});

describe('credential limiters count guesses, not successes', () => {
  test('blocks the 11th failed login', async () => {
    const app = appWith(limiters.credentials, 401);
    const results = await hit(app, 11);

    expect(results.slice(0, 10).every((r) => r.status === 401)).toBe(true);
    expect(results[10].status).toBe(429);
    expect(results[10].body.error).toBe('RATE_LIMITED');
    expect(results[10].body.message).toBeTruthy();
  });

  test('never blocks successful logins, however many', async () => {
    const app = appWith(limiters.credentials, 200);
    const results = await hit(app, 20);

    expect(results.every((r) => r.status === 200)).toBe(true);
  });

  test('successes do not consume the failure budget', async () => {
    const ok = appWith(limiters.credentials, 200);
    const bad = appWith(limiters.credentials, 401);

    await hit(ok, 10);
    const failures = await hit(bad, 11);

    // The full ten failures are still available after ten successes.
    expect(failures.slice(0, 10).every((r) => r.status === 401)).toBe(true);
    expect(failures[10].status).toBe(429);
  });

  test('blocks the 6th failed 2FA attempt', async () => {
    const app = appWith(limiters.twoFactor, 401);
    const results = await hit(app, 6);

    expect(results[4].status).toBe(401);
    expect(results[5].status).toBe(429);
  });

  test('blocks the 61st failed refresh but no number of successful ones', async () => {
    const bad = appWith(limiters.refresh, 401);
    const failures = await hit(bad, 61);
    expect(failures[59].status).toBe(401);
    expect(failures[60].status).toBe(429);

    const ok = appWith(createAuthLimiters({ skipInTest: false }).refresh, 200);
    const successes = await hit(ok, 100);
    expect(successes.every((r) => r.status === 200)).toBe(true);
  });
});

describe('side-effect limiters count every request', () => {
  // If anyone ever adds skipSuccessfulRequests to registration, account creation — which sends
  // mail on success — becomes unbounded. This test is the guard.
  test('blocks the 11th SUCCESSFUL registration', async () => {
    const app = appWith(limiters.register, 201);
    const results = await hit(app, 11);

    expect(results.slice(0, 10).every((r) => r.status === 201)).toBe(true);
    expect(results[10].status).toBe(429);
  });

  // forgot-password always returns 200 so it cannot be used to enumerate accounts. That makes
  // skipSuccessfulRequests especially dangerous here: it would remove the limit entirely and
  // leave a way to mail-bomb arbitrary addresses from our domain.
  test('blocks the 11th SUCCESSFUL password-reset request', async () => {
    const app = appWith(limiters.passwordReset, 200);
    const results = await hit(app, 11);

    expect(results.slice(0, 10).every((r) => r.status === 200)).toBe(true);
    expect(results[10].status).toBe(429);
  });
});

describe('buckets are independent', () => {
  // The original bug: one counter shared by register, login, refresh and the reset routes, so
  // page loads calling /refresh locked visitors out of signing up.
  test('exhausting register does not block login', async () => {
    const app = express();
    app.use(express.json());
    app.set('trust proxy', 1);
    app.post('/register', limiters.register, (req, res) => res.status(201).json({ ok: true }));
    app.post('/login', limiters.credentials, (req, res) => res.status(200).json({ ok: true }));

    for (let i = 0; i < 11; i += 1) {
      await request(app).post('/register').set('X-Forwarded-For', '203.0.113.9').send({});
    }
    const blocked = await request(app).post('/register').set('X-Forwarded-For', '203.0.113.9').send({});
    expect(blocked.status).toBe(429);

    const login = await request(app).post('/login').set('X-Forwarded-For', '203.0.113.9').send({});
    expect(login.status).toBe(200);
  });

  test('one address being blocked does not affect another', async () => {
    const app = appWith(limiters.register, 201);

    await hit(app, 11, '203.0.113.20');
    const blocked = await hit(app, 1, '203.0.113.20');
    expect(blocked[0].status).toBe(429);

    const other = await hit(app, 1, '203.0.113.21');
    expect(other[0].status).toBe(201);
  });
});

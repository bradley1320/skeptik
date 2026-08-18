/**
 * Rate limiters for the auth routes.
 *
 * These were one shared limiter guarding six routes off a single counter of 10 per IP per 15
 * minutes. Because the client calls POST /auth/refresh on every page load, ten page loads from
 * one address exhausted the budget and the visitor could no longer register or log in. Any
 * NAT'd network — an office, a campus, a mobile carrier — shares a single address, so the
 * failure arrived precisely when traffic did.
 *
 * They are split by what a *successful* request means on each endpoint, because that determines
 * whether `skipSuccessfulRequests` is safe:
 *
 *   - Where success means "the caller proved they hold a credential" (login, Google, 2FA,
 *     refresh), only failures are worth counting. The thing being limited is guessing, and a
 *     success is not a guess. The failure budget — what actually stops an attacker — is
 *     unchanged from before the split.
 *   - Where success has a side effect (register creates an account and sends mail; forgot-password
 *     and reset-password send mail and mutate credentials), the side effect *is* the abuse, so
 *     every request counts. This matters most for forgot-password, which always returns 200 to
 *     avoid leaking whether an address is registered: skipping successful requests there would
 *     make it unlimited, and turn it into a way to mail-bomb arbitrary third parties from our
 *     domain.
 *
 * `createAuthLimiters()` returns fresh instances backed by fresh stores on every call, which is
 * what makes them testable — the limiters skip themselves under NODE_ENV=test by default, so a
 * test that wants to exercise the real behaviour passes `skipInTest: false` and gets a clean
 * window instead of one polluted by every other test in the process.
 *
 * Note the counters live in the default in-process MemoryStore. Across multiple server instances
 * each keeps its own, so the effective limit is (instances × max). That predates this split and
 * is unchanged by it; moving to a shared store is the fix if we ever scale out.
 */

const rateLimit = require('express-rate-limit');
const config = require('../../config');

const WINDOW_MS = 15 * 60 * 1000;

const AUTH_LIMITS = {
  // Guessing a password or a Google credential. One bucket across both routes deliberately, so
  // alternating endpoints does not buy an attacker a second allowance.
  credentials: { max: 10, skipSuccessfulRequests: true },

  // Guessing a six-digit TOTP. Tighter, for the same reason.
  twoFactor: { max: 5, skipSuccessfulRequests: true },

  // Presenting a refresh cookie. Generous: a legitimate browser produces at most one *failed*
  // refresh, and successes cost nothing against the budget.
  refresh: { max: 60, skipSuccessfulRequests: true },

  // Creating an account. Success sends mail, so success counts.
  register: { max: 10, skipSuccessfulRequests: false },

  // Sending a reset link and consuming it. forgot-password always returns 200 by design, so
  // skipping successes here would remove the limit entirely.
  passwordReset: { max: 10, skipSuccessfulRequests: false },

  // Re-sending a verification link. Success sends mail.
  resend: { max: 5, skipSuccessfulRequests: false },
};

function makeLimiter({ max, message, skipSuccessfulRequests, keyGenerator, skipInTest }) {
  return rateLimit({
    windowMs: WINDOW_MS,
    max,
    skipSuccessfulRequests,
    keyGenerator,
    skip: () => skipInTest && config.env === 'test',
    handler: (req, res) => {
      res.status(429).json({ error: 'RATE_LIMITED', message });
    },
    standardHeaders: true,
    legacyHeaders: false,
  });
}

/**
 * @param {object} [options]
 * @param {boolean} [options.skipInTest] set false to exercise the limiters under NODE_ENV=test
 * @returns {object} a fresh limiter per name, each with its own store
 */
function createAuthLimiters({ skipInTest = true } = {}) {
  const byIp = (req) => req.ip;

  return {
    credentials: makeLimiter({
      ...AUTH_LIMITS.credentials,
      message: 'Too many attempts. Please try again in 15 minutes.',
      keyGenerator: byIp,
      skipInTest,
    }),
    twoFactor: makeLimiter({
      ...AUTH_LIMITS.twoFactor,
      message: 'Too many 2FA attempts. Please try again in 15 minutes.',
      keyGenerator: byIp,
      skipInTest,
    }),
    refresh: makeLimiter({
      ...AUTH_LIMITS.refresh,
      message: 'Too many attempts. Please try again in 15 minutes.',
      keyGenerator: byIp,
      skipInTest,
    }),
    register: makeLimiter({
      ...AUTH_LIMITS.register,
      message: 'Too many attempts. Please try again in 15 minutes.',
      keyGenerator: byIp,
      skipInTest,
    }),
    passwordReset: makeLimiter({
      ...AUTH_LIMITS.passwordReset,
      message: 'Too many attempts. Please try again in 15 minutes.',
      keyGenerator: byIp,
      skipInTest,
    }),
    // Keyed on the user id when we have one, since a caller who cannot log in has no id.
    // This limiter has never skipped in test and must not start: auth.test.js depends on its
    // real behaviour, and the existing suites already sit near the cap.
    resend: makeLimiter({
      ...AUTH_LIMITS.resend,
      message: 'Too many attempts. Please try again later.',
      keyGenerator: (req) => req.user?.userId || req.ip,
      skipInTest: false,
    }),
  };
}

module.exports = { createAuthLimiters, AUTH_LIMITS, WINDOW_MS };

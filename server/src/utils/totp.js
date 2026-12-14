const crypto = require('crypto');
const { TOTP, Secret } = require('otpauth');

const PERIOD_SECONDS = 30;

function createTOTP(secret, email) {
  return new TOTP({
    issuer: 'Skeptik',
    label: email || '',
    algorithm: 'SHA1',
    digits: 6,
    period: PERIOD_SECONDS,
    secret: Secret.fromBase32(secret),
  });
}

// Accept the code for the current 30-second step and one step either side. Checking only the
// current step rejected a code read at :28 and submitted at :32, and five rejections lock the
// login for 15 minutes. One step of drift is the usual allowance for authenticator apps.
function timingSafeVerifyTOTP(code, secret, now = Date.now()) {
  if (typeof code !== 'string' || !/^\d+$/.test(code)) return false;

  const totp = createTOTP(secret);
  let matched = false;
  for (const step of [-1, 0, 1]) {
    const expected = totp.generate({ timestamp: now + step * PERIOD_SECONDS * 1000 });
    // Pad with zeros (not spaces) to the expected length so length is not leaked.
    const codeBuffer = Buffer.from(code.padStart(expected.length, '0'));
    const expectedBuffer = Buffer.from(expected);
    // Check every step rather than returning early, so timing does not reveal which one matched.
    if (codeBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(codeBuffer, expectedBuffer)) {
      matched = true;
    }
  }
  return matched;
}

module.exports = { createTOTP, timingSafeVerifyTOTP };

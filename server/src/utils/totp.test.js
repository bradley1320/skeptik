const { TOTP, Secret } = require('otpauth');
const { timingSafeVerifyTOTP } = require('./totp');

const secret = new Secret().base32;
const codeAt = (ms) => new TOTP({ secret: Secret.fromBase32(secret), period: 30, digits: 6 }).generate({ timestamp: ms });

// A step boundary plus two seconds: the code shown at :28 is the previous step's.
const now = Math.floor(Date.now() / 30000) * 30000 + 2000;

test('accepts the current code', () => {
  expect(timingSafeVerifyTOTP(codeAt(now), secret, now)).toBe(true);
});

// Read at :28, submitted at :32. Only the current step used to be checked, so this failed, and
// five failures lock the login for 15 minutes.
test('accepts a code from the step that just ended', () => {
  expect(timingSafeVerifyTOTP(codeAt(now - 4000), secret, now)).toBe(true);
});

test('rejects a code two steps old', () => {
  expect(timingSafeVerifyTOTP(codeAt(now - 60000), secret, now)).toBe(false);
});

test('rejects anything that is not digits', () => {
  expect(timingSafeVerifyTOTP('12a456', secret, now)).toBe(false);
  expect(timingSafeVerifyTOTP(undefined, secret, now)).toBe(false);
});

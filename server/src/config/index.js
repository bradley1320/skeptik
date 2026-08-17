const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3001,
  databaseUrl: process.env.DATABASE_URL,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    twoFactorSecret: process.env.JWT_2FA_SECRET || process.env.JWT_ACCESS_SECRET,
    accessExpiresIn: '15m',
    refreshExpiresIn: '7d',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
  },
  resend: {
    apiKey: process.env.RESEND_API_KEY,
  },
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};

// Validate required env vars at startup.
// In production these are fatal: booting without them yields a server that passes its health
// check while silently failing — CORS rejecting every request, or verification emails that are
// never sent and never error. Failing the deploy is far easier to diagnose than that.
if (config.env !== 'test') {
  const required = [
    'DATABASE_URL',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    // Builds the CORS allowlist AND every link in verification/reset emails.
    'CLIENT_URL',
    // Without it, sendVerificationEmail resolves successfully having sent nothing.
    'RESEND_API_KEY',
    // Falls back to JWT_ACCESS_SECRET when unset, which makes a 2FA temp token usable as a
    // full access token. Listed here so a missing value reads as "not set" rather than as the
    // more cryptic "must differ from JWT_ACCESS_SECRET" below.
    'JWT_2FA_SECRET',
    // Google sign-in is the only way into a GOOGLE-provider account: those rows have a NULL
    // passwordHash, so password login cannot work for them.
    'GOOGLE_CLIENT_ID',
  ];
  const problems = required.filter((key) => !process.env[key]).map((key) => `${key} is not set`);

  if (config.env === 'production') {
    if (/^https?:\/\/localhost/i.test(config.clientUrl)) {
      problems.push('CLIENT_URL still points at localhost');
    }
    if (config.jwt.twoFactorSecret === config.jwt.accessSecret) {
      problems.push('JWT_2FA_SECRET must be set to a different value than JWT_ACCESS_SECRET');
    }
  }

  if (problems.length > 0) {
    const detail = problems.map((p) => `  - ${p}`).join('\n');
    if (config.env === 'production') {
      console.error(`Refusing to start — invalid environment configuration:\n${detail}`);
      process.exit(1);
    }
    console.error(`WARNING: environment configuration problems:\n${detail}`);
  }
}

module.exports = config;

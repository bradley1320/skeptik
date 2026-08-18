const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { TOTP, Secret } = require('otpauth');
const QRCode = require('qrcode');
const { sendVerificationEmail } = require('../../services/email');

const SALT_ROUNDS = 12;

function createTOTP(secret, email) {
  return new TOTP({
    issuer: 'Skeptik',
    label: email || '',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
}

function timingSafeVerifyTOTP(code, secret) {
  const totp = createTOTP(secret);
  const expected = totp.generate();

  // Validate input format before comparison
  if (typeof code !== 'string' || !/^\d+$/.test(code)) {
    return false;
  }

  // Pad with zeros (not spaces) to expected length to avoid leaking length info
  const normalizedCode = code.padStart(expected.length, '0');
  const codeBuffer = Buffer.from(normalizedCode);
  const expectedBuffer = Buffer.from(expected);

  if (codeBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(codeBuffer, expectedBuffer);
}
const PROFILE_SELECT = {
  id: true,
  email: true,
  emailVerified: true,
  authProvider: true,
  twoFactorEnabled: true,
  emailNotifications: true,
  createdAt: true,
  updatedAt: true,
};

class UsersService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async getProfile(userId) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: PROFILE_SELECT,
    });
  }

  async updateProfile(userId, data) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Object.assign(new Error('User not found'), { code: 'NOT_FOUND', statusCode: 404 });

    const updateData = {};

    if (data.email !== undefined) {
      const newEmail = data.email.trim().toLowerCase();

      if (newEmail !== user.email) {
        // Google OAuth users cannot change email
        if (user.authProvider === 'GOOGLE') {
          throw Object.assign(new Error('Email cannot be changed for Google accounts'), { code: 'GOOGLE_ACCOUNT', statusCode: 400 });
        }

        // Require current password to change email
        if (!data.currentPassword) {
          throw Object.assign(new Error('Current password is required to change email'), { code: 'PASSWORD_REQUIRED', statusCode: 400 });
        }

        const isValid = await bcrypt.compare(data.currentPassword, user.passwordHash);
        if (!isValid) {
          throw Object.assign(new Error('Current password is incorrect'), { code: 'INCORRECT_PASSWORD', statusCode: 403 });
        }

        // Generate new verification token
        const rawToken = crypto.randomBytes(32).toString('hex');
        const verifyToken = crypto.createHash('sha256').update(rawToken).digest('hex');
        const verifyTokenExp = new Date(Date.now() + 24 * 60 * 60 * 1000);

        updateData.email = newEmail;
        updateData.emailVerified = false;
        updateData.verifyToken = verifyToken;
        updateData.verifyTokenExp = verifyTokenExp;

        // Send verification email to new address (fire-and-forget)
        sendVerificationEmail(newEmail, rawToken).catch((e) => {
          console.error('Failed to send verification email:', e.message);
        });
      }
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: PROFILE_SELECT,
    });
  }

  /**
   * Permanently delete the account. Cascades to scans, sessions and trusted devices, and
   * cannot be undone — so it re-authenticates, the same as changing a password or email did.
   * Until now the only irreversible action was the one requiring nothing.
   * Google accounts have a NULL passwordHash and confirm by typing their email instead.
   */
  async deleteAccount(userId, confirmation = {}) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Object.assign(new Error('User not found'), { code: 'NOT_FOUND', statusCode: 404 });

    if (user.authProvider === 'GOOGLE') {
      const typed = (confirmation.confirmEmail || '').trim().toLowerCase();
      if (typed !== user.email.toLowerCase()) {
        throw Object.assign(new Error('Type your email address to confirm deletion'), {
          code: 'CONFIRMATION_REQUIRED',
          statusCode: 400,
        });
      }
    } else {
      if (!confirmation.currentPassword) {
        throw Object.assign(new Error('Current password is required to delete your account'), {
          code: 'PASSWORD_REQUIRED',
          statusCode: 400,
        });
      }
      const isValid = await bcrypt.compare(confirmation.currentPassword, user.passwordHash);
      if (!isValid) {
        throw Object.assign(new Error('Current password is incorrect'), {
          code: 'INCORRECT_PASSWORD',
          statusCode: 403,
        });
      }
    }

    await this.prisma.user.delete({ where: { id: userId } });
  }

  async changePassword(userId, currentPassword, newPassword) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      const err = new Error('User not found');
      err.code = 'NOT_FOUND';
      err.statusCode = 404;
      throw err;
    }

    if (user.authProvider === 'GOOGLE') {
      const err = new Error('Password cannot be changed for Google accounts');
      err.code = 'GOOGLE_ACCOUNT';
      err.statusCode = 400;
      throw err;
    }

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      const err = new Error('Current password is incorrect');
      err.code = 'INCORRECT_PASSWORD';
      err.statusCode = 403;
      throw err;
    }

    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });

    await this.prisma.trustedDevice.deleteMany({
      where: { userId },
    });
  }

  async getDailyUsage(userId) {
    // Must match the limiter's boundary exactly, or the count shown and the count enforced
    // disagree for part of every day. See middleware/rateLimiter.js.
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const used = await this.prisma.scan.count({
      where: {
        userId,
        createdAt: { gte: startOfDay },
        verdict: { not: 'INCONCLUSIVE' },
      },
    });

    return { used };
  }

  // --- 2FA ---

  async setup2FA(userId) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Object.assign(new Error('User not found'), { code: 'NOT_FOUND', statusCode: 404 });
    if (user.authProvider === 'GOOGLE') throw Object.assign(new Error('2FA is not available for Google accounts'), { code: 'GOOGLE_ACCOUNT', statusCode: 400 });
    if (user.twoFactorEnabled) throw Object.assign(new Error('2FA is already enabled'), { code: 'ALREADY_ENABLED', statusCode: 400 });

    const secret = new Secret();
    const secretBase32 = secret.base32;

    // Store pending secret temporarily — NOT persisted as the real secret until verified
    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorSecret: secretBase32, twoFactorEnabled: false } });

    const totp = createTOTP(secretBase32, user.email);
    const qrCodeDataUrl = await QRCode.toDataURL(totp.toString());

    return { secret: secretBase32, qrCodeDataUrl };
  }

  async verify2FASetup(userId, code) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorSecret) throw Object.assign(new Error('2FA setup not started'), { code: 'NOT_SETUP', statusCode: 400 });
    if (user.twoFactorEnabled) throw Object.assign(new Error('2FA is already enabled'), { code: 'ALREADY_ENABLED', statusCode: 400 });

    const isValid = timingSafeVerifyTOTP(code, user.twoFactorSecret);
    if (!isValid) {
      // Clear the pending secret after too many failed attempts would be handled by rate limiter
      throw Object.assign(new Error('Invalid TOTP code'), { code: 'INVALID_CODE', statusCode: 400 });
    }

    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: true } });

    return { message: '2FA enabled successfully' };
  }

  async disable2FA(userId, code) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorEnabled) throw Object.assign(new Error('2FA is not enabled'), { code: 'NOT_ENABLED', statusCode: 400 });

    const isValid = timingSafeVerifyTOTP(code, user.twoFactorSecret);
    if (!isValid) throw Object.assign(new Error('Invalid TOTP code'), { code: 'INVALID_CODE', statusCode: 400 });

    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: false, twoFactorSecret: null } });

    await this.prisma.trustedDevice.deleteMany({ where: { userId } });
  }

  // --- Session Management ---

  async getSessions(userId, currentToken) {
    const sessions = await this.prisma.refreshToken.findMany({
      where: { userId },
      select: { id: true, createdAt: true, expiresAt: true, token: true },
      orderBy: { createdAt: 'desc' },
    });

    // Compare tokens without holding raw token data longer than necessary
    return sessions.map((s) => {
      const isCurrent = currentToken ? s.token === currentToken : false;
      return {
        id: s.id,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        isCurrent,
      };
    });
  }

  async revokeSession(userId, sessionId) {
    const session = await this.prisma.refreshToken.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw Object.assign(new Error('Session not found'), { code: 'NOT_FOUND', statusCode: 404 });
    }
    await this.prisma.refreshToken.delete({ where: { id: sessionId } });
  }

  async revokeAllSessions(userId, currentToken) {
    const where = { userId };
    if (currentToken) {
      where.NOT = { token: currentToken };
    }
    const result = await this.prisma.refreshToken.deleteMany({ where });

    await this.prisma.trustedDevice.deleteMany({ where: { userId } });

    return result.count;
  }

  // --- Notification Preferences ---

  async updateNotificationPreferences(userId, emailNotifications) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { emailNotifications },
      select: PROFILE_SELECT,
    });
  }
}

module.exports = { UsersService };

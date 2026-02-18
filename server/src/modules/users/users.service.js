const bcrypt = require('bcrypt');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');

const SALT_ROUNDS = 12;
const PROFILE_SELECT = {
  id: true,
  email: true,
  emailVerified: true,
  authProvider: true,
  twoFactorEnabled: true,
  emailNotifications: true,
  tier: true,
  stripeCustomerId: true,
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
    const updateData = {};

    if (data.email !== undefined) {
      updateData.email = data.email.trim().toLowerCase();
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: PROFILE_SELECT,
    });
  }

  async deleteAccount(userId) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.stripeCustomerId) {
      const { stripe } = require('../payments/payments.service');
      const subs = await stripe.subscriptions.list({ customer: user.stripeCustomerId });
      for (const sub of subs.data) {
        await stripe.subscriptions.cancel(sub.id);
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
  }

  async getMonthlyUsage(userId) {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    return this.prisma.scan.count({
      where: {
        userId,
        createdAt: { gte: startOfMonth },
        verdict: { not: 'INCONCLUSIVE' },
      },
    });
  }

  // --- 2FA ---

  async setup2FA(userId) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Object.assign(new Error('User not found'), { code: 'NOT_FOUND', statusCode: 404 });
    if (user.authProvider === 'GOOGLE') throw Object.assign(new Error('2FA is not available for Google accounts'), { code: 'GOOGLE_ACCOUNT', statusCode: 400 });
    if (user.twoFactorEnabled) throw Object.assign(new Error('2FA is already enabled'), { code: 'ALREADY_ENABLED', statusCode: 400 });

    const secret = authenticator.generateSecret();
    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorSecret: secret } });

    const otpauth = authenticator.keyuri(user.email, 'Skeptik', secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauth);

    return { secret, qrCodeDataUrl };
  }

  async verify2FASetup(userId, code) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorSecret) throw Object.assign(new Error('2FA setup not started'), { code: 'NOT_SETUP', statusCode: 400 });

    const isValid = authenticator.verify({ token: code, secret: user.twoFactorSecret });
    if (!isValid) throw Object.assign(new Error('Invalid TOTP code'), { code: 'INVALID_CODE', statusCode: 400 });

    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: true } });

    return { message: '2FA enabled successfully' };
  }

  async disable2FA(userId, code) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorEnabled) throw Object.assign(new Error('2FA is not enabled'), { code: 'NOT_ENABLED', statusCode: 400 });

    const isValid = authenticator.verify({ token: code, secret: user.twoFactorSecret });
    if (!isValid) throw Object.assign(new Error('Invalid TOTP code'), { code: 'INVALID_CODE', statusCode: 400 });

    await this.prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: false, twoFactorSecret: null } });
  }

  // --- Session Management ---

  async getSessions(userId, currentToken) {
    const sessions = await this.prisma.refreshToken.findMany({
      where: { userId },
      select: { id: true, createdAt: true, expiresAt: true, token: true },
      orderBy: { createdAt: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      isCurrent: s.token === currentToken,
    }));
  }

  async revokeSession(userId, sessionId) {
    const session = await this.prisma.refreshToken.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw Object.assign(new Error('Session not found'), { code: 'NOT_FOUND', statusCode: 404 });
    }
    await this.prisma.refreshToken.delete({ where: { id: sessionId } });
  }

  async revokeAllSessions(userId, currentToken) {
    const result = await this.prisma.refreshToken.deleteMany({
      where: { userId, NOT: { token: currentToken || '' } },
    });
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

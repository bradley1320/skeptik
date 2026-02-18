const bcrypt = require('bcrypt');

const SALT_ROUNDS = 12;

class UsersService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async getProfile(userId) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        authProvider: true,
        tier: true,
        stripeCustomerId: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return user;
  }

  async updateProfile(userId, data) {
    const updateData = {};

    if (data.email !== undefined) {
      updateData.email = data.email.trim().toLowerCase();
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        email: true,
        emailVerified: true,
        authProvider: true,
        tier: true,
        stripeCustomerId: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return user;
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
}

module.exports = { UsersService };

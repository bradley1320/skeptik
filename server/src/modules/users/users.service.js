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

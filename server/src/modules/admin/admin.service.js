class AdminService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async grantPro(email, days) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { subscription: true },
    });

    if (!user) {
      return { error: 'NOT_FOUND', message: 'User not found' };
    }

    if (user.subscription && user.subscription.status === 'ACTIVE') {
      return { error: 'CONFLICT', message: 'User has active Stripe subscription, no override needed' };
    }

    const proExpiresAt = new Date();
    proExpiresAt.setDate(proExpiresAt.getDate() + days);

    const updated = await this.prisma.user.update({
      where: { email },
      data: { tier: 'PRO', proExpiresAt },
      select: { email: true, tier: true, proExpiresAt: true },
    });

    return { data: updated };
  }

  async revokePro(email) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { subscription: true },
    });

    if (!user) {
      return { error: 'NOT_FOUND', message: 'User not found' };
    }

    if (user.subscription && user.subscription.status === 'ACTIVE') {
      return { error: 'CONFLICT', message: 'Cannot revoke Stripe subscription via admin' };
    }

    const updated = await this.prisma.user.update({
      where: { email },
      data: { tier: 'FREE', proExpiresAt: null },
      select: { email: true, tier: true },
    });

    return { data: updated };
  }
}

module.exports = { AdminService };

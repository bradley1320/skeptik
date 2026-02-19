const Stripe = require('stripe');
const config = require('../../config');
const { sendSubscriptionChangeEmail } = require('../../services/email');

const stripe = config.stripe.secretKey
  ? new Stripe(config.stripe.secretKey)
  : null;

const STATUS_MAP = {
  active: 'ACTIVE',
  canceled: 'CANCELED',
  past_due: 'PAST_DUE',
  incomplete: 'CANCELED',
  incomplete_expired: 'CANCELED',
  unpaid: 'PAST_DUE',
  paused: 'CANCELED',
};

/**
 * Extract current period dates from a Stripe subscription object.
 * Newer Stripe API versions moved these fields to items.data[0].
 */
function getPeriodDates(stripeSub) {
  const item = stripeSub.items?.data?.[0];
  const start = item?.current_period_start ?? stripeSub.current_period_start;
  const end = item?.current_period_end ?? stripeSub.current_period_end;
  return {
    currentPeriodStart: new Date(start * 1000),
    currentPeriodEnd: new Date(end * 1000),
  };
}

class PaymentsService {
  constructor(prisma) {
    this.prisma = prisma;
  }

  async createCheckoutSession(userId) {
    console.log(`[CHECKOUT] Starting for user ${userId}`);
    console.log(`[CHECKOUT] Stripe key prefix: ${config.stripe.secretKey?.substring(0, 8)}`);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      const err = new Error('User not found');
      err.statusCode = 404;
      err.errorCode = 'NOT_FOUND';
      throw err;
    }

    let stripeCustomerId = user.stripeCustomerId;
    console.log(`[CHECKOUT] DB stripeCustomerId: ${stripeCustomerId}`);

    // Verify existing customer is valid, or create a new one
    if (stripeCustomerId) {
      try {
        await stripe.customers.retrieve(stripeCustomerId);
        console.log(`[CHECKOUT] Customer valid: ${stripeCustomerId}`);
      } catch (err) {
        console.log(`[CHECKOUT] Customer invalid: ${err.message} — clearing from DB`);
        await this.prisma.user.update({
          where: { id: userId },
          data: { stripeCustomerId: null },
        });
        stripeCustomerId = null;
      }
    }

    if (!stripeCustomerId) {
      console.log(`[CHECKOUT] Creating new Stripe customer for ${user.email}`);
      const customer = await stripe.customers.create({ email: user.email, metadata: { userId } });
      stripeCustomerId = customer.id;
      await this.prisma.user.update({
        where: { id: userId },
        data: { stripeCustomerId },
      });
      console.log(`[CHECKOUT] New customer created: ${stripeCustomerId}`);
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: stripeCustomerId,
      line_items: [{ price: config.stripe.proPriceId, quantity: 1 }],
      success_url: `${config.clientUrl}/dashboard?checkout=success`,
      cancel_url: `${config.clientUrl}/pricing?checkout=cancelled`,
      metadata: { userId },
    });

    console.log(`[CHECKOUT] Session created, redirecting`);
    return session.url;
  }

  async createPortalSession(userId) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      const err = new Error('User not found');
      err.statusCode = 404;
      err.errorCode = 'NOT_FOUND';
      throw err;
    }

    if (!user.stripeCustomerId) {
      const err = new Error('No billing account found');
      err.statusCode = 400;
      err.errorCode = 'BAD_REQUEST';
      throw err;
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${config.clientUrl}/dashboard`,
    });

    return session.url;
  }

  async handleWebhook(rawBody, signature) {
    const event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      config.stripe.webhookSecret,
    );

    // Idempotency: skip already-processed events
    const existing = await this.prisma.processedEvent.findUnique({
      where: { eventId: event.id },
    });
    if (existing) return;

    switch (event.type) {
      case 'checkout.session.completed':
        await this._handleCheckoutCompleted(event);
        break;
      case 'customer.subscription.updated':
        await this._handleSubscriptionUpdated(event);
        break;
      case 'customer.subscription.deleted':
        await this._handleSubscriptionDeleted(event);
        break;
      case 'invoice.payment_failed':
        await this._handlePaymentFailed(event);
        break;
      case 'charge.refunded':
        await this._handleChargeRefunded(event);
        break;
      case 'charge.dispute.created':
        await this._handleChargeRefunded(event);
        break;
      default:
        break;
    }
  }

  async _handleCheckoutCompleted(event) {
    const session = event.data.object;
    const userId = session.metadata.userId;
    const subscriptionId = session.subscription;

    const stripeSub = await stripe.subscriptions.retrieve(subscriptionId);
    const period = getPeriodDates(stripeSub);

    await this.prisma.$transaction([
      this.prisma.subscription.create({
        data: {
          userId,
          stripeSubscriptionId: subscriptionId,
          plan: 'pro',
          status: 'ACTIVE',
          ...period,
        },
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: { tier: 'PRO' },
      }),
      this.prisma.processedEvent.create({
        data: { eventId: event.id },
      }),
    ]);

    // Send activation email
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailNotifications: true } });
    if (user?.emailNotifications) {
      sendSubscriptionChangeEmail(user.email, 'activated').catch((e) => console.error('Failed to send subscription email:', e.message));
    }
  }

  async _handleSubscriptionUpdated(event) {
    const stripeSub = event.data.object;
    const status = STATUS_MAP[stripeSub.status] || 'CANCELED';
    const tier = status === 'ACTIVE' ? 'PRO' : 'FREE';

    const subscription = await this.prisma.subscription.findUnique({
      where: { stripeSubscriptionId: stripeSub.id },
    });
    if (!subscription) return;

    const period = getPeriodDates(stripeSub);

    await this.prisma.$transaction([
      this.prisma.subscription.update({
        where: { stripeSubscriptionId: stripeSub.id },
        data: {
          status,
          ...period,
        },
      }),
      this.prisma.user.update({
        where: { id: subscription.userId },
        data: { tier },
      }),
      this.prisma.processedEvent.create({
        data: { eventId: event.id },
      }),
    ]);
  }

  async _handleSubscriptionDeleted(event) {
    const stripeSub = event.data.object;

    const subscription = await this.prisma.subscription.findUnique({
      where: { stripeSubscriptionId: stripeSub.id },
    });
    if (!subscription) return;

    await this.prisma.$transaction([
      this.prisma.subscription.delete({
        where: { stripeSubscriptionId: stripeSub.id },
      }),
      this.prisma.user.update({
        where: { id: subscription.userId },
        data: { tier: 'FREE' },
      }),
      this.prisma.processedEvent.create({
        data: { eventId: event.id },
      }),
    ]);

    // Send cancellation email
    const user = await this.prisma.user.findUnique({ where: { id: subscription.userId }, select: { email: true, emailNotifications: true } });
    if (user?.emailNotifications) {
      sendSubscriptionChangeEmail(user.email, 'canceled').catch((e) => console.error('Failed to send subscription email:', e.message));
    }
  }

  async _handlePaymentFailed(event) {
    const invoice = event.data.object;
    const subscriptionId = invoice.subscription;

    const subscription = await this.prisma.subscription.findUnique({
      where: { stripeSubscriptionId: subscriptionId },
    });
    if (!subscription) return;

    await this.prisma.$transaction([
      this.prisma.subscription.update({
        where: { stripeSubscriptionId: subscriptionId },
        data: { status: 'PAST_DUE' },
      }),
      this.prisma.user.update({
        where: { id: subscription.userId },
        data: { tier: 'FREE' },
      }),
      this.prisma.processedEvent.create({
        data: { eventId: event.id },
      }),
    ]);

    // Send payment failed email
    const user = await this.prisma.user.findUnique({ where: { id: subscription.userId }, select: { email: true, emailNotifications: true } });
    if (user?.emailNotifications) {
      sendSubscriptionChangeEmail(user.email, 'past_due').catch((e) => console.error('Failed to send payment failed email:', e.message));
    }
  }

  async _handleChargeRefunded(event) {
    const charge = event.data.object;
    const customerId = charge.customer;
    if (!customerId) return;

    const user = await this.prisma.user.findUnique({
      where: { stripeCustomerId: customerId },
    });
    if (!user) return;

    const subscription = await this.prisma.subscription.findUnique({
      where: { userId: user.id },
    });

    const ops = [
      this.prisma.user.update({
        where: { id: user.id },
        data: { tier: 'FREE' },
      }),
      this.prisma.processedEvent.create({
        data: { eventId: event.id },
      }),
    ];

    if (subscription) {
      ops.unshift(
        this.prisma.subscription.delete({
          where: { userId: user.id },
        }),
      );
    }

    await this.prisma.$transaction(ops);

    // Cancel the Stripe subscription if it's still active
    if (subscription) {
      stripe.subscriptions.cancel(subscription.stripeSubscriptionId).catch((e) =>
        console.error('Failed to cancel Stripe subscription after refund:', e.message),
      );
    }

    if (user.emailNotifications !== false) {
      const action = event.type === 'charge.disputed' ? 'canceled' : 'canceled';
      sendSubscriptionChangeEmail(user.email, action).catch((e) =>
        console.error('Failed to send refund email:', e.message),
      );
    }
  }

  async isProUser(userId) {
    const sub = await this.prisma.subscription.findUnique({ where: { userId } });
    return sub?.status === 'ACTIVE';
  }
}

module.exports = { PaymentsService, stripe };

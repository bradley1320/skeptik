// ── Mocks must be set up before any imports ─────────────────────────────────
const mockPrisma = {
  user: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
  subscription: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
  processedEvent: { create: jest.fn(), findUnique: jest.fn() },
  refreshToken: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
  scan: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn() },
  $transaction: jest.fn(),
  $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$12$hashedpassword'),
  compare: jest.fn(),
}));

const mockStripe = {
  customers: { create: jest.fn(), retrieve: jest.fn() },
  checkout: { sessions: { create: jest.fn() } },
  billingPortal: { sessions: { create: jest.fn() } },
  subscriptions: { retrieve: jest.fn(), list: jest.fn(), cancel: jest.fn() },
  webhooks: { constructEvent: jest.fn() },
};

jest.mock('stripe', () => {
  return jest.fn(() => mockStripe);
});

const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../../config');

config.jwt.accessSecret = 'test-access-secret';
config.jwt.refreshSecret = 'test-refresh-secret';
config.stripe.secretKey = 'sk_test_fake';
config.stripe.webhookSecret = 'whsec_test_fake';
config.stripe.proPriceId = 'price_test_fake';

const { app } = require('../../app');

function makeToken(payload = { userId: 'test-user-id', email: 'test@test.com', tier: 'FREE' }) {
  return jwt.sign(payload, config.jwt.accessSecret, { expiresIn: '15m' });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPrisma.$transaction.mockImplementation((arr) => Promise.resolve(arr));
});

// ── Checkout ─────────────────────────────────────────────────────────────────
describe('POST /api/payments/checkout', () => {
  test('creates checkout session and returns URL (200)', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@test.com',
      stripeCustomerId: 'cus_existing',
    });
    mockStripe.customers.retrieve.mockResolvedValue({ id: 'cus_existing' });
    mockStripe.checkout.sessions.create.mockResolvedValue({
      url: 'https://checkout.stripe.com/session123',
    });

    const res = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.url).toBe('https://checkout.stripe.com/session123');
    expect(mockStripe.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'subscription',
        customer: 'cus_existing',
      }),
    );
  });

  test('creates Stripe customer if user has none', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@test.com',
      stripeCustomerId: null,
    });
    mockStripe.customers.create.mockResolvedValue({ id: 'cus_new' });
    mockPrisma.user.update.mockResolvedValue({});
    mockStripe.checkout.sessions.create.mockResolvedValue({
      url: 'https://checkout.stripe.com/session456',
    });

    const res = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(mockStripe.customers.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'test@test.com' }),
    );
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'test-user-id' },
        data: { stripeCustomerId: 'cus_new' },
      }),
    );
  });

  test('returns 401 without auth', async () => {
    const res = await request(app).post('/api/payments/checkout');
    expect(res.status).toBe(401);
  });
});

// ── Portal ───────────────────────────────────────────────────────────────────
describe('POST /api/payments/portal', () => {
  test('creates portal session and returns URL (200)', async () => {
    const token = makeToken();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@test.com',
      stripeCustomerId: 'cus_existing',
    });
    mockStripe.billingPortal.sessions.create.mockResolvedValue({
      url: 'https://billing.stripe.com/portal123',
    });

    const res = await request(app)
      .post('/api/payments/portal')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.url).toBe('https://billing.stripe.com/portal123');
  });

  test('returns 401 without auth', async () => {
    const res = await request(app).post('/api/payments/portal');
    expect(res.status).toBe(401);
  });
});

// ── Webhook ──────────────────────────────────────────────────────────────────
describe('POST /api/webhooks/stripe', () => {
  const validSignature = 'valid-sig';

  test('valid signature processes event and returns 200', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      id: 'evt_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata: { userId: 'test-user-id' },
          subscription: 'sub_123',
        },
      },
    });
    mockPrisma.processedEvent.findUnique.mockResolvedValue(null);
    mockStripe.subscriptions.retrieve.mockResolvedValue({
      current_period_start: 1700000000,
      current_period_end: 1702592000,
    });

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', validSignature)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ type: 'checkout.session.completed' }));

    expect(res.status).toBe(200);
    expect(res.body.received).toBe(true);
    expect(mockPrisma.$transaction).toHaveBeenCalled();
  });

  test('invalid signature is rejected (400)', async () => {
    mockStripe.webhooks.constructEvent.mockImplementation(() => {
      throw new Error('Invalid signature');
    });

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', 'bad-sig')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ type: 'test' }));

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Webhook processing failed');
  });

  test('duplicate event ID is skipped', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      id: 'evt_duplicate',
      type: 'checkout.session.completed',
      data: { object: { metadata: { userId: 'test-user-id' }, subscription: 'sub_123' } },
    });
    mockPrisma.processedEvent.findUnique.mockResolvedValue({ eventId: 'evt_duplicate' });

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', validSignature)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ type: 'checkout.session.completed' }));

    expect(res.status).toBe(200);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  test('checkout.session.completed creates subscription and upgrades tier', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      id: 'evt_checkout',
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata: { userId: 'user-1' },
          subscription: 'sub_abc',
        },
      },
    });
    mockPrisma.processedEvent.findUnique.mockResolvedValue(null);
    mockStripe.subscriptions.retrieve.mockResolvedValue({
      current_period_start: 1700000000,
      current_period_end: 1702592000,
    });

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', validSignature)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ type: 'checkout.session.completed' }));

    expect(res.status).toBe(200);

    const txArgs = mockPrisma.$transaction.mock.calls[0][0];
    // Transaction should contain 3 operations: create subscription, update user tier, create processed event
    expect(txArgs).toHaveLength(3);
  });

  test('customer.subscription.deleted removes sub and downgrades tier', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      id: 'evt_deleted',
      type: 'customer.subscription.deleted',
      data: {
        object: { id: 'sub_abc' },
      },
    });
    mockPrisma.processedEvent.findUnique.mockResolvedValue(null);
    mockPrisma.subscription.findUnique.mockResolvedValue({
      id: 'internal-sub-id',
      userId: 'user-1',
      stripeSubscriptionId: 'sub_abc',
    });

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', validSignature)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ type: 'customer.subscription.deleted' }));

    expect(res.status).toBe(200);

    const txArgs = mockPrisma.$transaction.mock.calls[0][0];
    expect(txArgs).toHaveLength(3);
  });

  test('invoice.payment_failed sets PAST_DUE and downgrades', async () => {
    mockStripe.webhooks.constructEvent.mockReturnValue({
      id: 'evt_failed',
      type: 'invoice.payment_failed',
      data: {
        object: { subscription: 'sub_abc' },
      },
    });
    mockPrisma.processedEvent.findUnique.mockResolvedValue(null);
    mockPrisma.subscription.findUnique.mockResolvedValue({
      id: 'internal-sub-id',
      userId: 'user-1',
      stripeSubscriptionId: 'sub_abc',
    });

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', validSignature)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ type: 'invoice.payment_failed' }));

    expect(res.status).toBe(200);

    const txArgs = mockPrisma.$transaction.mock.calls[0][0];
    expect(txArgs).toHaveLength(3);
  });
});

// ── isProUser ────────────────────────────────────────────────────────────────
describe('PaymentsService.isProUser', () => {
  // Direct unit test using the service
  const { PaymentsService } = require('./payments.service');
  const service = new PaymentsService(mockPrisma);

  test('returns true when subscription is ACTIVE', async () => {
    mockPrisma.subscription.findUnique.mockResolvedValue({ status: 'ACTIVE' });
    const result = await service.isProUser('user-1');
    expect(result).toBe(true);
  });

  test('returns false when subscription is CANCELED', async () => {
    mockPrisma.subscription.findUnique.mockResolvedValue({ status: 'CANCELED' });
    const result = await service.isProUser('user-1');
    expect(result).toBe(false);
  });

  test('returns false when subscription is PAST_DUE', async () => {
    mockPrisma.subscription.findUnique.mockResolvedValue({ status: 'PAST_DUE' });
    const result = await service.isProUser('user-1');
    expect(result).toBe(false);
  });

  test('returns false when no subscription exists', async () => {
    mockPrisma.subscription.findUnique.mockResolvedValue(null);
    const result = await service.isProUser('user-1');
    expect(result).toBe(false);
  });
});

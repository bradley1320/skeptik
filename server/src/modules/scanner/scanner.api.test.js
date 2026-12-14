// ── Mocks must be set up before any imports ─────────────────────────────────
const mockPrisma = {
  user: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), update: jest.fn() },
  refreshToken: { create: jest.fn(), findUnique: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
  scan: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn() },
  $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$12$hashedpassword'),
  compare: jest.fn(),
}));

jest.mock('../../middleware/rateLimiter', () => ({
  scanRateLimiter: jest.fn(() => (req, res, next) => next()),
}));

jest.mock('../../middleware/requireVerified', () => (req, res, next) => next());

const request = require('supertest');
const jwt = require('jsonwebtoken');
const config = require('../../config');

config.jwt.accessSecret = 'test-access-secret';
config.jwt.refreshSecret = 'test-refresh-secret';

const { app } = require('../../app');

function makeToken(payload = { userId: 'test-user-id', email: 'test@test.com' }) {
  return jwt.sign(payload, config.jwt.accessSecret, { expiresIn: '15m' });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('POST /api/scan (authenticated)', () => {
  test('requires authentication (401)', async () => {
    const res = await request(app)
      .post('/api/scan')
      .send({ text: 'Some job posting text' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });

  test('rejects empty text (400)', async () => {
    const token = makeToken();
    const res = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  test('rejects missing text field (400)', async () => {
    const token = makeToken();
    const res = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  test('rejects text over 50000 chars (400)', async () => {
    const token = makeToken();
    const longText = 'a'.repeat(50001);

    const res = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: longText });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  test('returns scan result for valid text', async () => {
    const token = makeToken();
    mockPrisma.scan.create.mockResolvedValue({ id: 'scan-1' });

    const res = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Software Engineer at Acme Corp. Requirements: 3 years experience with Node.js.' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('trustScore');
    expect(res.body).toHaveProperty('verdict');
    expect(res.body).toHaveProperty('flags');
  });

  // The text used to go through an HTML sanitizer, which deleted anything in angle brackets.
  // A scam's From: line lost the very address the scanner looks for.
  test('keeps an address written in angle brackets, and flags it', async () => {
    mockPrisma.scan.create.mockResolvedValue({ id: 'scan-1' });
    const text =
      'From: Hiring Team <amazon.hiring.dept@gmail.com>\n' +
      'Customer Service Representative, remote. You have been selected for an online interview. ' +
      'Starting pay is $28 per hour with full benefits. Reply to confirm your interest.';

    const res = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${makeToken()}`)
      .send({ text });

    expect(res.status).toBe(200);
    expect(res.body.flags.map((f) => f.rule)).toContain('generic_email');
    const stored = mockPrisma.scan.create.mock.calls[0][0].data.inputText;
    expect(stored).toContain('<amazon.hiring.dept@gmail.com>');
  });

  // The length check runs on the raw text. The old sanitizer then HTML-escaped it, so a quoted
  // email thread just under the limit came out over it and the scanner threw: a 500.
  test('scans a quoted email thread just under the limit', async () => {
    mockPrisma.scan.create.mockResolvedValue({ id: 'scan-1' });
    const line = '> Please confirm you can start Monday & send the signed offer back. <ok>\n';
    let text = 'From: Recruiter <jobs@example.com>\nSoftware engineer role at Example Corp.\n';
    while (text.length + line.length <= 14990) text += line;

    const res = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${makeToken()}`)
      .send({ text });

    expect(res.status).toBe(200);
    expect(mockPrisma.scan.create.mock.calls[0][0].data.inputText).toBe(text);
  });

  // Postgres cannot store NUL in a text column, so it has to go before the write.
  test('drops characters the database cannot store', async () => {
    mockPrisma.scan.create.mockResolvedValue({ id: 'scan-1' });
    const text =
      'From: Hiring Team <amazon.hiring.dept@gmail.com>\u0000\n' +
      'Customer Service Representative, remote. You have been selected for an online interview. ' +
      'Starting pay is $28 per hour with full benefits. Reply to confirm your interest. \uD83D';

    const res = await request(app)
      .post('/api/scan')
      .set('Authorization', `Bearer ${makeToken()}`)
      .send({ text });

    expect(res.status).toBe(200);
    const stored = mockPrisma.scan.create.mock.calls[0][0].data.inputText;
    expect(stored).not.toMatch(/\u0000|\uD83D/);
    expect(stored).toContain('Reply to confirm your interest.');
  });
});

describe('GET /api/scans', () => {
  test('returns paginated scan history', async () => {
    const token = makeToken();
    const scans = [
      { id: 'scan-1', trustScore: 85, verdict: 'SAFE', createdAt: new Date().toISOString() },
      { id: 'scan-2', trustScore: 30, verdict: 'SCAM', createdAt: new Date().toISOString() },
    ];

    mockPrisma.scan.findMany.mockResolvedValue(scans);
    mockPrisma.scan.count.mockResolvedValue(2);

    const res = await request(app)
      .get('/api/scans')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('scans');
    expect(res.body).toHaveProperty('pagination');
    expect(res.body.pagination.total).toBe(2);
    expect(res.body.scans).toHaveLength(2);
  });

  test('requires authentication (401)', async () => {
    const res = await request(app).get('/api/scans');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
  });
});

describe('GET /api/scans/:id', () => {
  test('returns scan for owner', async () => {
    const token = makeToken();
    const scan = {
      id: 'scan-1',
      userId: 'test-user-id',
      trustScore: 85,
      verdict: 'SAFE',
      flags: [],
      metadata: {},
    };

    mockPrisma.scan.findUnique.mockResolvedValue(scan);

    const res = await request(app)
      .get('/api/scans/scan-1')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe('scan-1');
  });

  test('returns 404 for wrong user scan', async () => {
    const token = makeToken();
    const scan = {
      id: 'scan-2',
      userId: 'other-user-id',
      trustScore: 50,
      verdict: 'SUSPICIOUS',
    };

    mockPrisma.scan.findUnique.mockResolvedValue(scan);

    const res = await request(app)
      .get('/api/scans/scan-2')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('NOT_FOUND');
  });

  test('returns 404 when scan does not exist', async () => {
    const token = makeToken();
    mockPrisma.scan.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/scans/nonexistent')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('NOT_FOUND');
  });
});

// The server runs in UTC but the history list shows the user's own day. 02:30 UTC on
// 10 March is the evening of 9 March in Chicago, so that is the day the chart and CSV use.
describe('days follow the browser time zone', () => {
  const evening = new Date('2026-03-10T02:30:00Z');
  const scan = { createdAt: evening, verdict: 'SAFE', trustScore: 90, flags: [] };
  const auth = () => ({ Authorization: `Bearer ${makeToken()}` });

  test('the CSV export dates a scan by the browser zone', async () => {
    mockPrisma.scan.findMany.mockResolvedValue([scan]);
    const res = await request(app).get('/api/scans/export').query({ tz: 'America/Chicago' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.text.split('\n')[1]).toMatch(/^2026-03-09,SAFE,90,/);
  });

  test('an unknown zone leaves the export in UTC', async () => {
    mockPrisma.scan.findMany.mockResolvedValue([scan]);
    const res = await request(app).get('/api/scans/export').query({ tz: 'Not/A_Zone' }).set(auth());
    expect(res.text.split('\n')[1]).toMatch(/^2026-03-10,/);
  });

  describe('analytics', () => {
    // Only Date is faked: supertest needs the real timers.
    beforeEach(() => {
      jest.useFakeTimers({
        now: new Date('2026-03-10T03:00:00Z'),
        doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate',
          'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
      });
      mockPrisma.scan.findMany.mockResolvedValue([scan]);
      mockPrisma.scan.groupBy = jest.fn().mockResolvedValue([{ verdict: 'SAFE', _count: { verdict: 1 } }]);
      mockPrisma.scan.count.mockResolvedValue(1);
      mockPrisma.scan.aggregate = jest.fn().mockResolvedValue({ _avg: { trustScore: 90 }, _count: 1 });
    });
    afterEach(() => jest.useRealTimers());

    test('the chart counts the scan on the browser day and covers 31 local days', async () => {
      const res = await request(app).get('/api/scans/analytics').query({ tz: 'America/Chicago' }).set(auth());
      expect(res.status).toBe(200);
      const days = res.body.scansOverTime;
      expect(days).toHaveLength(31);
      expect(days[30]).toEqual({ date: '2026-03-09', count: 1 });
      expect(days[0].date).toBe('2026-02-07');
      // The window opens at Chicago's midnight, not the server's.
      const since = mockPrisma.scan.findMany.mock.calls[0][0].where.createdAt.gte;
      expect(since.toISOString()).toBe('2026-02-07T06:00:00.000Z');
    });

    test('without a zone the chart stays in UTC', async () => {
      const res = await request(app).get('/api/scans/analytics').set(auth());
      expect(res.body.scansOverTime.at(-1)).toEqual({ date: '2026-03-10', count: 1 });
    });
  });
});

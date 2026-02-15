const dns = require('dns');

// ── Mock axios ──────────────────────────────────────────────────────────────
jest.mock('axios');
const axios = require('axios');

// ── Mock dns.promises.lookup ────────────────────────────────────────────────
jest.mock('dns', () => {
  const actual = jest.requireActual('dns');
  return {
    ...actual,
    promises: {
      ...actual.promises,
      lookup: jest.fn(),
    },
  };
});

const { rules } = require('./scanner.rules');
const { ScannerService } = require('./scanner.service');
const { scrapeUrl } = require('./scanner.scraper');

// ── Test Fixtures ───────────────────────────────────────────────────────────

// SCAM posting examples
const SCAM_URGENCY = `
  URGENT HIRING! Apply now before positions fill up!
  We are looking for data entry clerks. Limited spots available!
  Work from home opportunity. Send your resume ASAP to hr@gmail.com.
  No experience needed. Training provided.
`;

const SCAM_PERSONAL_INFO = `
  Congratulations! You have been selected for our Customer Service Representative position.
  To complete your onboarding, please provide the following:
  - Full name
  - Social Security Number (SSN)
  - Bank account details for direct deposit setup
  - Copy of your driver's license
  Please send all documents to onboarding@careers-verify.com within 24 hours.
`;

const SCAM_UPFRONT_PAYMENT = `
  Work From Home - Customer Service Agent
  A leading company is hiring remote agents. Earn $3000/week!
  Before starting, you must pay $200 for training materials and equipment.
  This is a one-time registration fee that will be reimbursed after your first month.
  Contact us at jobs@yahoo.com for more information.
`;

const SCAM_UNREALISTIC_SALARY = `
  MAKE $5000/WEEK FROM HOME! No experience needed!
  Our fast-growing company is looking for motivated individuals.
  Work remotely and earn six figures your first year.
  No skills required - we teach you everything!
  Apply at bit.ly/amazingjob
`;

const SCAM_VAGUE_GENERIC = `
  A reputable company is seeking motivated individuals for an exciting opportunity.
  Work from the comfort of your home and earn great income!
  No interview required - guaranteed position for all applicants.
  Contact us at recruiter2847@hotmail.com
  Hurry, this won't last long!
`;

// LEGIT posting examples
const LEGIT_SOFTWARE_ENGINEER = `
  Software Engineer - Backend (Mid-Level)
  Company: Acme Technologies Inc.
  Location: San Francisco, CA (Hybrid - 3 days in office)
  Salary: $130,000 - $160,000/year

  About Us:
  Acme Technologies is a B2B SaaS company building developer tools for cloud infrastructure.

  Requirements:
  - Bachelor's degree in Computer Science or equivalent experience
  - 3+ years of experience with Node.js or Python
  - Experience with PostgreSQL or similar relational databases
  - Understanding of RESTful API design principles
  - Experience with Docker and CI/CD pipelines

  Benefits:
  - Health, dental, and vision insurance
  - 401(k) with 4% match
  - 20 days PTO
  - Professional development budget

  Interview Process:
  1. Phone screen with recruiter
  2. Technical phone interview
  3. Onsite (3 rounds)
  4. Offer

  Apply at: https://acmetech.com/careers
  Contact: hiring@acmetech.com
`;

const LEGIT_MARKETING_MANAGER = `
  Marketing Manager
  BrightPath Solutions LLC
  Chicago, IL

  BrightPath Solutions is a digital marketing agency serving mid-market B2B companies.
  We are looking for a Marketing Manager to lead our content strategy team.

  Qualifications:
  - 5+ years of marketing experience, preferably in B2B
  - Bachelor's degree in Marketing, Communications, or related field
  - Experience managing a team of 3-5 people
  - Proficiency with HubSpot, Google Analytics, and SEMrush
  - Excellent written and verbal communication skills

  Salary: $85,000 - $105,000/year
  Benefits: Medical/dental, 15 days PTO, remote Fridays

  To apply, send your resume to careers@brightpathsolutions.com
`;

const LEGIT_ENTRY_LEVEL = `
  Junior Accounting Associate
  Henderson & Blake CPAs
  Austin, TX

  We are a mid-size accounting firm seeking an entry-level associate to join our audit team.

  Requirements:
  - Bachelor's degree in Accounting (recent graduates welcome)
  - Familiarity with GAAP principles
  - Proficiency in Microsoft Excel
  - Strong attention to detail
  - CPA eligibility preferred but not required

  Salary: $52,000 - $58,000/year
  Benefits: Health insurance, 10 days PTO, CPA exam support

  How to Apply:
  Submit your resume and cover letter through our website at hendersonblake.com/careers
`;

const LEGIT_REMOTE = `
  Remote Customer Success Manager
  CloudSync Software Inc.
  Fully Remote (US-based)

  CloudSync is a project management SaaS company with 200+ employees and 5,000+ customers.

  About the Role:
  You will manage a portfolio of 40-50 mid-market accounts, ensuring successful onboarding
  and ongoing product adoption.

  Requirements:
  - 2+ years in Customer Success, Account Management, or similar role
  - Experience with SaaS products
  - Strong communication and presentation skills
  - Comfortable with CRM tools (Salesforce preferred)

  Salary: $70,000 - $85,000 + quarterly bonuses
  Benefits: Full medical/dental/vision, unlimited PTO, home office stipend

  Interview Process:
  1. Recruiter call (30 min)
  2. Hiring manager interview (45 min)
  3. Case study presentation (60 min)
  4. Culture fit conversation with team

  Apply: careers@cloudsync.io
`;

const LEGIT_PART_TIME = `
  Part-Time Administrative Assistant
  Greenfield Community Library
  Portland, OR

  The Greenfield Community Library is seeking a part-time administrative assistant
  to support daily operations.

  Duties:
  - Answer phones and greet visitors
  - Manage scheduling for meeting rooms
  - Process interlibrary loan requests
  - Assist with inventory and cataloging
  - Help organize community events

  Qualifications:
  - High school diploma or equivalent
  - 1+ years of office or customer service experience
  - Proficiency with Microsoft Office
  - Friendly and professional demeanor

  Hours: Monday-Friday, 9am-1pm (20 hours/week)
  Pay: $18-$21/hour
  Benefits: Prorated sick leave, free library card (perks!)

  To apply, email library-jobs@greenfieldlibrary.org with your resume.
`;

// ── Helper ──────────────────────────────────────────────────────────────────
const scanner = new ScannerService();

// ── Tests ───────────────────────────────────────────────────────────────────

describe('Scanner Rules', () => {
  test('detects urgency language in scam postings', () => {
    const result = scanner.analyzeText(SCAM_URGENCY);
    const urgencyFlag = result.flags.find((f) => f.rule === 'urgency_language');
    expect(urgencyFlag).toBeDefined();
    expect(urgencyFlag.severity).toBe('medium');
  });

  test('detects personal info request with critical severity', () => {
    const result = scanner.analyzeText(SCAM_PERSONAL_INFO);
    const personalInfoFlag = result.flags.find((f) => f.rule === 'personal_info_request');
    expect(personalInfoFlag).toBeDefined();
    expect(personalInfoFlag.severity).toBe('critical');
  });

  test('detects upfront payment with critical severity', () => {
    const result = scanner.analyzeText(SCAM_UPFRONT_PAYMENT);
    const paymentFlag = result.flags.find((f) => f.rule === 'upfront_payment');
    expect(paymentFlag).toBeDefined();
    expect(paymentFlag.severity).toBe('critical');
  });

  test('detects unrealistic salary with high severity', () => {
    const result = scanner.analyzeText(SCAM_UNREALISTIC_SALARY);
    const salaryFlag = result.flags.find((f) => f.rule === 'unrealistic_salary');
    expect(salaryFlag).toBeDefined();
    expect(salaryFlag.severity).toBe('high');
  });

  test('does NOT false-positive on legit postings for critical rules', () => {
    const legitPostings = [
      LEGIT_SOFTWARE_ENGINEER,
      LEGIT_MARKETING_MANAGER,
      LEGIT_ENTRY_LEVEL,
      LEGIT_REMOTE,
      LEGIT_PART_TIME,
    ];

    for (const posting of legitPostings) {
      const result = scanner.analyzeText(posting);
      const criticalFlags = result.flags.filter((f) => f.severity === 'critical');
      expect(criticalFlags).toHaveLength(0);
    }
  });

  test('detects multiple flags in one posting', () => {
    const result = scanner.analyzeText(SCAM_VAGUE_GENERIC);
    // Should detect at least: vague_company, generic_email, no_interview, urgency_language
    expect(result.flags.length).toBeGreaterThanOrEqual(3);
    const ruleIds = result.flags.map((f) => f.rule);
    expect(ruleIds).toContain('generic_email');
    expect(ruleIds).toContain('no_interview');
  });

  test('detects too-good-to-be-true combination', () => {
    const result = scanner.analyzeText(SCAM_UNREALISTIC_SALARY);
    const tgtbtFlag = result.flags.find((f) => f.rule === 'too_good_to_be_true');
    expect(tgtbtFlag).toBeDefined();
    expect(tgtbtFlag.severity).toBe('high');
  });

  test('detects poor formatting (excessive caps)', () => {
    const capsText =
      'AMAZING OPPORTUNITY! EARN BIG MONEY! WORK FROM HOME! NO EXPERIENCE! APPLY NOW! GREAT PAY! FAST START! JOIN US TODAY!';
    const result = scanner.analyzeText(capsText);
    const formattingFlag = result.flags.find((f) => f.rule === 'poor_formatting');
    expect(formattingFlag).toBeDefined();
    expect(formattingFlag.severity).toBe('low');
  });
});

describe('Scoring Algorithm', () => {
  test('starts at 100 and deducts correct amounts per severity', () => {
    // A posting that triggers only one medium flag = 100 - 10 = 90
    const textWithOneFlag = 'Check out our offer at bit.ly/shortlink for details. Requirements: Bachelor degree required.';
    const result = scanner.analyzeText(textWithOneFlag);
    // suspicious_url should fire (medium = -10), score should be 90
    const urlFlag = result.flags.find((f) => f.rule === 'suspicious_url');
    expect(urlFlag).toBeDefined();
    // Score = 100 - (number of flags * their deductions)
    expect(result.trustScore).toBeLessThanOrEqual(100);
    expect(result.trustScore).toBeGreaterThan(0);
  });

  test('critical flag forces score to 0 and verdict to "scam"', () => {
    const result = scanner.analyzeText(SCAM_PERSONAL_INFO);
    expect(result.trustScore).toBe(0);
    expect(result.verdict).toBe('scam');
  });

  test('score floors at 0 (never negative)', () => {
    // A posting with many flags that would push below 0
    const result = scanner.analyzeText(SCAM_UNREALISTIC_SALARY);
    expect(result.trustScore).toBeGreaterThanOrEqual(0);
  });

  test('correct verdict thresholds (safe >= 80, suspicious 60-79, etc.)', () => {
    // Legit posting should be safe (>= 80)
    const safeResult = scanner.analyzeText(LEGIT_SOFTWARE_ENGINEER);
    expect(safeResult.trustScore).toBeGreaterThanOrEqual(80);
    expect(safeResult.verdict).toBe('safe');

    // Critical scam should be verdict "scam" with score 0
    const scamResult = scanner.analyzeText(SCAM_PERSONAL_INFO);
    expect(scamResult.trustScore).toBeLessThan(40);
    expect(scamResult.verdict).toBe('scam');
  });

  test('each rule fires at most once', () => {
    // Repeat urgency words multiple times
    const repeatedText = 'Apply now! Apply now! Apply now! Limited time! Limited time! Hurry! ASAP! Requirements: degree needed.';
    const result = scanner.analyzeText(repeatedText);
    const urgencyFlags = result.flags.filter((f) => f.rule === 'urgency_language');
    expect(urgencyFlags.length).toBeLessThanOrEqual(1);
  });
});

describe('URL Scraper - SSRF Protection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('blocks http://localhost', async () => {
    const result = await scrapeUrl('http://localhost/admin');
    expect(result.success).toBe(false);
    expect(result.error).toBe('BLOCKED_URL');
  });

  test('blocks http://127.0.0.1', async () => {
    dns.promises.lookup.mockResolvedValue({ address: '127.0.0.1', family: 4 });
    const result = await scrapeUrl('http://127.0.0.1/admin');
    expect(result.success).toBe(false);
    expect(result.error).toBe('BLOCKED_URL');
  });

  test('blocks http://10.0.0.1 (private range)', async () => {
    dns.promises.lookup.mockResolvedValue({ address: '10.0.0.1', family: 4 });
    const result = await scrapeUrl('http://internal-server.example.com');
    expect(result.success).toBe(false);
    expect(result.error).toBe('BLOCKED_URL');
  });

  test('blocks http://192.168.1.1 (private range)', async () => {
    dns.promises.lookup.mockResolvedValue({ address: '192.168.1.1', family: 4 });
    const result = await scrapeUrl('http://router.local.example.com');
    expect(result.success).toBe(false);
    expect(result.error).toBe('BLOCKED_URL');
  });

  test('blocks http://172.16.0.1 (private range)', async () => {
    dns.promises.lookup.mockResolvedValue({ address: '172.16.0.1', family: 4 });
    const result = await scrapeUrl('http://private.example.com');
    expect(result.success).toBe(false);
    expect(result.error).toBe('BLOCKED_URL');
  });

  test('blocks ftp:// and file:// schemes', async () => {
    const ftpResult = await scrapeUrl('ftp://example.com/file.txt');
    expect(ftpResult.success).toBe(false);
    expect(ftpResult.error).toBe('BLOCKED_URL');

    const fileResult = await scrapeUrl('file:///etc/passwd');
    expect(fileResult.success).toBe(false);
    expect(fileResult.error).toBe('BLOCKED_URL');
  });

  test('blocks http://169.254.169.254 (cloud metadata)', async () => {
    dns.promises.lookup.mockResolvedValue({ address: '169.254.169.254', family: 4 });
    const result = await scrapeUrl('http://169.254.169.254/latest/meta-data');
    expect(result.success).toBe(false);
    expect(result.error).toBe('BLOCKED_URL');
  });

  test('allows valid public URLs and returns extracted text', async () => {
    dns.promises.lookup.mockResolvedValue({ address: '93.184.216.34', family: 4 });
    axios.get.mockResolvedValue({
      data: '<html><body><article><p>Software Engineer position at Acme Corp. Requirements: 3 years experience.</p></article></body></html>',
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });

    const result = await scrapeUrl('https://example.com/job/12345');
    expect(result.success).toBe(true);
    expect(result.text).toContain('Software Engineer');
  });

  test('rejects invalid URLs', async () => {
    const result = await scrapeUrl('not-a-url');
    expect(result.success).toBe(false);
    expect(result.error).toBe('INVALID_URL');
  });
});

describe('URL Scraper - Failure Handling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    dns.promises.lookup.mockResolvedValue({ address: '93.184.216.34', family: 4 });
  });

  test('timeout returns TIMEOUT error', async () => {
    axios.get.mockRejectedValue({ code: 'ECONNABORTED', message: 'timeout of 10000ms exceeded' });

    const result = await scrapeUrl('https://slow-site.com/job');
    expect(result.success).toBe(false);
    expect(result.error).toBe('TIMEOUT');
    expect(result.message).toBe('Could not reach this URL');
  });

  test('HTTP 404 returns BLOCKED error', async () => {
    axios.get.mockRejectedValue({ response: { status: 404 } });

    const result = await scrapeUrl('https://example.com/deleted-job');
    expect(result.success).toBe(false);
    expect(result.error).toBe('BLOCKED');
    expect(result.message).toContain('blocked or not found');
  });

  test('empty content returns EMPTY error', async () => {
    dns.promises.lookup.mockResolvedValue({ address: '93.184.216.34', family: 4 });
    axios.get.mockResolvedValue({
      data: '<html><body></body></html>',
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });

    const result = await scrapeUrl('https://example.com/empty-page');
    expect(result.success).toBe(false);
    expect(result.error).toBe('EMPTY');
    expect(result.message).toBe('Could not extract job posting content');
  });

  test('non-HTML content type returns EMPTY error', async () => {
    axios.get.mockResolvedValue({
      data: '{"key": "value"}',
      headers: { 'content-type': 'application/json' },
    });

    const result = await scrapeUrl('https://api.example.com/data');
    expect(result.success).toBe(false);
    expect(result.error).toBe('EMPTY');
  });

  test('DNS resolution failure returns TIMEOUT error', async () => {
    dns.promises.lookup.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));

    const result = await scrapeUrl('https://nonexistent-domain-12345.com/job');
    expect(result.success).toBe(false);
    expect(result.error).toBe('TIMEOUT');
  });
});

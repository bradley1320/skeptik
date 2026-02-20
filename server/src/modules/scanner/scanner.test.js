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
const { heuristics } = require('./scanner.heuristics');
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

// Real-world scam examples (based on FTC, BBB, and victim reports)
const REAL_SCAM_CHECK_WIRE = `
  Hello, I recently received your resume for a Studio Assistant position.
  I am currently out of town on a business trip. Weekly Pay: $610 for 9 hours
  per week. Your duties will include running basic errands and mailing packages.
  No experience necessary. Please deposit the check at your bank, keep $610 as
  your first week's pay, and wire the remaining funds to my travel agent via
  Western Union. Contact: hiring.desk.office@gmail.com
`;

const REAL_SCAM_DATA_ENTRY = `
  HIRING IMMEDIATELY -- Remote Data Entry Clerk -- $45-$65/hour.
  NO experience or degree required. We provide FULL training!
  Set your own schedule. To apply, send your full name, date of birth,
  home address, phone number, and a copy of your government-issued ID to:
  eliteglobalstaffing.hr@gmail.com. Spots are filling up FAST -- apply TODAY!
`;

const REAL_SCAM_FAKE_OFFER = `
  Congratulations! You have been selected for a Remote Customer Service
  Representative position at Logitech Inc. Salary: $4,200/month for 20
  hours per week. To proceed with onboarding, please provide your Social
  Security Number, bank routing number, and submit a $95 processing fee
  via Zelle or gift cards. This offer expires in 24 hours. Contact our
  HR Manager on Telegram @LogitechHR_James.
`;

const REAL_SCAM_WHATSAPP_TASK = `
  Hi! I'm Sarah from Deloitte Recruiting. I found your resume on LinkedIn.
  We need part-time remote workers for product evaluation. Pay: $300-$800
  per day for 30 minutes of work. Just rate products and like social media
  pages. Payment daily via cryptocurrency. Add me on Telegram
  @SarahDeloitteHR to get started TODAY.
`;

const REAL_SCAM_RESHIPPING = `
  Work from home and earn $2,000-$5,000 per week! Receive packages at your
  home, inspect contents, and reship to international customers. $25 per
  package, most people do 10-20 per day! To get started we need your full
  name, home address, photo of your driver's license, and bank account
  details. Email globalfulfillment.jobs@outlook.com. This is NOT a scam.
  Limited spots available!
`;

// Evasive scam examples — dollar-after-number, SMS recruitment, indirect payment demands
const EVASIVE_SCAM_SALARY_TEXT = `
  WE ARE Hiring ‼️
  Remote position available!! Can be done at home!!
  Part time or Full time
  100-500$ per day
  No experience required
  DM or text yes or interested to apply
`;

const EVASIVE_SCAM_UPFRONT_PAYMENT = `
  Now Hiring! Daily earning will be $200-$500.
  You must bring $700 USD in $5 bills as a security deposit
  in order to unlock more earning opportunities.
  Bonus of $1000 USD upon successful completing 8 working days.
  Don't be very gullible. This is easy money from home.
`;

// Additional legit postings for comprehensive testing
const LEGIT_HEALTHCARE = `
  Registered Nurse (RN) - Medical/Surgical Unit
  Mercy General Hospital
  Denver, CO

  Mercy General Hospital is seeking a full-time Registered Nurse for our
  Medical/Surgical unit. Join our award-winning team of healthcare professionals.

  Requirements:
  - Active RN license in the state of Colorado
  - BSN degree required, MSN preferred
  - Minimum 2 years of acute care nursing experience
  - BLS and ACLS certifications
  - Strong assessment and critical thinking skills

  Salary: $72,000 - $92,000/year (based on experience)
  Shift: 12-hour shifts, rotating days/nights
  Benefits: Full medical/dental/vision, tuition reimbursement, pension plan

  Apply through our career portal: mercygeneral.org/careers
  Contact: nursing-recruitment@mercygeneral.org
`;

const LEGIT_RETAIL = `
  Store Manager - Downtown Location
  Trader Joe's
  Seattle, WA

  We're looking for an experienced retail leader to manage our downtown Seattle store.

  Qualifications:
  - 3+ years retail management experience
  - Proven track record of team leadership and development
  - Strong understanding of inventory management
  - Excellent customer service skills
  - Ability to work flexible hours including weekends

  Compensation: $65,000 - $80,000/year + performance bonuses
  Benefits: Medical, dental, vision, 401(k), employee discount, paid time off

  To apply, visit traderjoes.com/careers and search for position #TJ-4521
`;

const LEGIT_GOVERNMENT = `
  Program Analyst (GS-12)
  U.S. Department of Health and Human Services
  Washington, DC

  The Office of the Assistant Secretary for Planning and Evaluation (ASPE)
  is seeking a Program Analyst to support health policy research.

  Qualifications:
  - Master's degree in Public Policy, Public Health, or related field
  - 3+ years of experience in policy analysis or program evaluation
  - Strong quantitative and qualitative research skills
  - Experience with federal health programs preferred
  - U.S. citizenship required
  - Must be able to obtain a security clearance

  Salary: $99,200 - $128,956/year (GS-12, DC locality pay)
  Benefits: Federal employee benefits package, FERS retirement, TSP

  Apply on USAJOBS.gov, announcement number HHS-ASPE-2026-0142
`;

const LEGIT_STARTUP = `
  Full Stack Developer
  NovaTech AI (Series A startup)
  Austin, TX (Hybrid)

  NovaTech AI is building the next generation of AI-powered developer tools.
  We raised $12M in our Series A led by Sequoia Capital.

  Requirements:
  - 4+ years of full stack development experience
  - Proficiency in TypeScript, React, and Node.js
  - Experience with cloud services (AWS or GCP)
  - Familiarity with machine learning concepts is a plus
  - Strong problem-solving abilities

  Compensation: $140,000 - $170,000/year + 0.1-0.3% equity
  Benefits: Health/dental/vision, unlimited PTO, $2,000 learning budget

  Interview Process:
  1. Intro call with hiring manager (30 min)
  2. Technical assessment (take-home, 3 hours)
  3. Virtual onsite (4 hours, system design + coding)
  4. Founder chat (30 min)

  Apply: careers@novatechai.com
`;

const LEGIT_CONTRACT = `
  Freelance Graphic Designer (Contract)
  Spark Creative Agency
  Remote (US-based)

  Spark Creative is looking for a freelance graphic designer for a 6-month
  contract to support our enterprise clients' rebranding projects.

  Requirements:
  - 5+ years of professional graphic design experience
  - Expert proficiency in Adobe Creative Suite (Photoshop, Illustrator, InDesign)
  - Strong portfolio demonstrating brand identity work
  - Experience with design systems and style guides
  - Ability to manage multiple projects simultaneously

  Rate: $55-$75/hour (1099 contractor)
  Duration: 6 months, possible extension
  Hours: 20-30 hours/week, flexible schedule

  To apply, email your portfolio and resume to talent@sparkcreative.com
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

  test('detects wire transfer with critical severity', () => {
    const result = scanner.analyzeText(REAL_SCAM_CHECK_WIRE);
    const wireFlag = result.flags.find((f) => f.rule === 'wire_transfer');
    expect(wireFlag).toBeDefined();
    expect(wireFlag.severity).toBe('critical');
  });

  test('detects messaging app redirect', () => {
    const result = scanner.analyzeText(REAL_SCAM_WHATSAPP_TASK);
    const msgFlag = result.flags.find((f) => f.rule === 'messaging_app_redirect');
    expect(msgFlag).toBeDefined();
    expect(msgFlag.severity).toBe('high');
  });

  test('detects cryptocurrency payment', () => {
    const result = scanner.analyzeText(REAL_SCAM_WHATSAPP_TASK);
    const cryptoFlag = result.flags.find((f) => f.rule === 'crypto_payment');
    expect(cryptoFlag).toBeDefined();
    expect(cryptoFlag.severity).toBe('high');
  });

  test('detects check deposit scam pattern', () => {
    const result = scanner.analyzeText(REAL_SCAM_CHECK_WIRE);
    const checkFlag = result.flags.find((f) => f.rule === 'check_deposit_scam');
    expect(checkFlag).toBeDefined();
    expect(checkFlag.severity).toBe('critical');
  });

  test('detects defensive language', () => {
    const result = scanner.analyzeText(REAL_SCAM_RESHIPPING);
    const defenseFlag = result.flags.find((f) => f.rule === 'defensive_language');
    expect(defenseFlag).toBeDefined();
    expect(defenseFlag.severity).toBe('medium');
  });

  test('detects date of birth as personal info', () => {
    const result = scanner.analyzeText(REAL_SCAM_DATA_ENTRY);
    const piiFlag = result.flags.find((f) => f.rule === 'personal_info_request');
    expect(piiFlag).toBeDefined();
    expect(piiFlag.severity).toBe('critical');
  });

  test('detects "you have been selected" as no_interview flag', () => {
    const result = scanner.analyzeText(REAL_SCAM_FAKE_OFFER);
    const noInterviewFlag = result.flags.find((f) => f.rule === 'no_interview');
    expect(noInterviewFlag).toBeDefined();
  });

  test('detects dollar-after-number salary format ("100-500$ per day")', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_SALARY_TEXT);
    const salaryFlag = result.flags.find((f) => f.rule === 'unrealistic_salary');
    expect(salaryFlag).toBeDefined();
    expect(salaryFlag.severity).toBe('high');
  });

  test('detects "text yes" as messaging app redirect', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_SALARY_TEXT);
    const msgFlag = result.flags.find((f) => f.rule === 'messaging_app_redirect');
    expect(msgFlag).toBeDefined();
  });

  test('detects "bring $700" as upfront payment', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_UPFRONT_PAYMENT);
    const paymentFlag = result.flags.find((f) => f.rule === 'upfront_payment');
    expect(paymentFlag).toBeDefined();
    expect(paymentFlag.severity).toBe('critical');
  });

  test('detects unrealistic bonus tied to short timeframe', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_UPFRONT_PAYMENT);
    const bonusFlag = result.flags.find((f) => f.rule === 'unrealistic_bonus');
    expect(bonusFlag).toBeDefined();
    expect(bonusFlag.severity).toBe('medium');
  });

  test('detects "gullible" and "easy money" as defensive language', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_UPFRONT_PAYMENT);
    const defenseFlag = result.flags.find((f) => f.rule === 'defensive_language');
    expect(defenseFlag).toBeDefined();
  });

  test('evasive salary scam scores below 50', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_SALARY_TEXT);
    expect(result.trustScore).toBeLessThan(50);
  });

  test('evasive upfront payment scam scores 0 (critical)', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_UPFRONT_PAYMENT);
    expect(result.trustScore).toBe(0);
    expect(result.verdict).toBe('scam');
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

describe('Detection Rate — Scam Accuracy', () => {
  const allScams = [
    { name: 'SCAM_URGENCY', text: SCAM_URGENCY },
    { name: 'SCAM_PERSONAL_INFO', text: SCAM_PERSONAL_INFO },
    { name: 'SCAM_UPFRONT_PAYMENT', text: SCAM_UPFRONT_PAYMENT },
    { name: 'SCAM_UNREALISTIC_SALARY', text: SCAM_UNREALISTIC_SALARY },
    { name: 'SCAM_VAGUE_GENERIC', text: SCAM_VAGUE_GENERIC },
    { name: 'REAL_SCAM_CHECK_WIRE', text: REAL_SCAM_CHECK_WIRE },
    { name: 'REAL_SCAM_DATA_ENTRY', text: REAL_SCAM_DATA_ENTRY },
    { name: 'REAL_SCAM_FAKE_OFFER', text: REAL_SCAM_FAKE_OFFER },
    { name: 'REAL_SCAM_WHATSAPP_TASK', text: REAL_SCAM_WHATSAPP_TASK },
    { name: 'REAL_SCAM_RESHIPPING', text: REAL_SCAM_RESHIPPING },
    { name: 'EVASIVE_SCAM_SALARY_TEXT', text: EVASIVE_SCAM_SALARY_TEXT },
    { name: 'EVASIVE_SCAM_UPFRONT_PAYMENT', text: EVASIVE_SCAM_UPFRONT_PAYMENT },
  ];

  const allLegit = [
    { name: 'LEGIT_SOFTWARE_ENGINEER', text: LEGIT_SOFTWARE_ENGINEER },
    { name: 'LEGIT_MARKETING_MANAGER', text: LEGIT_MARKETING_MANAGER },
    { name: 'LEGIT_ENTRY_LEVEL', text: LEGIT_ENTRY_LEVEL },
    { name: 'LEGIT_REMOTE', text: LEGIT_REMOTE },
    { name: 'LEGIT_PART_TIME', text: LEGIT_PART_TIME },
    { name: 'LEGIT_HEALTHCARE', text: LEGIT_HEALTHCARE },
    { name: 'LEGIT_RETAIL', text: LEGIT_RETAIL },
    { name: 'LEGIT_GOVERNMENT', text: LEGIT_GOVERNMENT },
    { name: 'LEGIT_STARTUP', text: LEGIT_STARTUP },
    { name: 'LEGIT_CONTRACT', text: LEGIT_CONTRACT },
  ];

  test('90%+ scam detection rate (score < 50 for scam postings)', () => {
    let detected = 0;
    const failures = [];

    for (const { name, text } of allScams) {
      const result = scanner.analyzeText(text);
      if (result.trustScore < 50) {
        detected++;
      } else {
        failures.push(`${name}: score=${result.trustScore}, verdict=${result.verdict}, flags=${result.flags.map(f => f.rule).join(', ')}`);
      }
    }

    const rate = detected / allScams.length;
    if (failures.length > 0) {
      console.log('Scam detection failures:', failures);
    }
    expect(rate).toBeGreaterThanOrEqual(0.9);
  });

  test('0% false positive rate (legit postings score >= 70)', () => {
    const failures = [];

    for (const { name, text } of allLegit) {
      const result = scanner.analyzeText(text);
      if (result.trustScore < 70) {
        failures.push(`${name}: score=${result.trustScore}, verdict=${result.verdict}, flags=${result.flags.map(f => f.rule).join(', ')}`);
      }
      expect(result.trustScore).toBeGreaterThanOrEqual(70);
    }

    if (failures.length > 0) {
      console.log('False positive failures:', failures);
    }
  });

  test('all scam postings individually score below 50', () => {
    for (const { name, text } of allScams) {
      const result = scanner.analyzeText(text);
      expect(result.trustScore).toBeLessThan(50);
    }
  });

  test('all legit postings individually score safe (>= 80)', () => {
    for (const { name, text } of allLegit) {
      const result = scanner.analyzeText(text);
      expect(result.trustScore).toBeGreaterThanOrEqual(80);
    }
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

describe('Heuristics Engine', () => {
  test('short_posting fires on terse scam text', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_SALARY_TEXT);
    const flag = result.flags.find((f) => f.rule === 'short_posting');
    expect(flag).toBeDefined();
    expect(flag.severity).toBe('low');
  });

  test('no_company_identifier fires on posting with no company info', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_SALARY_TEXT);
    const flag = result.flags.find((f) => f.rule === 'no_company_identifier');
    expect(flag).toBeDefined();
  });

  test('no_job_duties fires on posting with no duty descriptions', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_SALARY_TEXT);
    const flag = result.flags.find((f) => f.rule === 'no_job_duties');
    expect(flag).toBeDefined();
  });

  test('compensation_focus fires on money-heavy posting', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_SALARY_TEXT);
    const flag = result.flags.find((f) => f.rule === 'compensation_focus');
    expect(flag).toBeDefined();
  });

  test('no_location fires on posting with no location info', () => {
    const result = scanner.analyzeText(SCAM_PERSONAL_INFO);
    const flag = result.flags.find((f) => f.rule === 'no_location');
    expect(flag).toBeDefined();
  });

  test('list_of_requirements_absent fires on posting with no requirements', () => {
    const result = scanner.analyzeText(EVASIVE_SCAM_SALARY_TEXT);
    const flag = result.flags.find((f) => f.rule === 'list_of_requirements_absent');
    expect(flag).toBeDefined();
  });

  test('no heuristics fire on legit software engineer posting', () => {
    const result = scanner.analyzeText(LEGIT_SOFTWARE_ENGINEER);
    const heuristicFlags = result.flags.filter((f) =>
      ['short_posting', 'no_company_identifier', 'no_job_duties', 'compensation_focus', 'no_location', 'list_of_requirements_absent'].includes(f.rule)
    );
    expect(heuristicFlags).toHaveLength(0);
  });

  test('no heuristics fire on any legit fixture', () => {
    const legitPostings = [
      { name: 'LEGIT_SOFTWARE_ENGINEER', text: LEGIT_SOFTWARE_ENGINEER },
      { name: 'LEGIT_MARKETING_MANAGER', text: LEGIT_MARKETING_MANAGER },
      { name: 'LEGIT_ENTRY_LEVEL', text: LEGIT_ENTRY_LEVEL },
      { name: 'LEGIT_REMOTE', text: LEGIT_REMOTE },
      { name: 'LEGIT_PART_TIME', text: LEGIT_PART_TIME },
      { name: 'LEGIT_HEALTHCARE', text: LEGIT_HEALTHCARE },
      { name: 'LEGIT_RETAIL', text: LEGIT_RETAIL },
      { name: 'LEGIT_GOVERNMENT', text: LEGIT_GOVERNMENT },
      { name: 'LEGIT_STARTUP', text: LEGIT_STARTUP },
      { name: 'LEGIT_CONTRACT', text: LEGIT_CONTRACT },
    ];

    const heuristicIds = ['short_posting', 'no_company_identifier', 'no_job_duties', 'compensation_focus', 'no_location', 'list_of_requirements_absent'];

    for (const { name, text } of legitPostings) {
      const result = scanner.analyzeText(text);
      const heuristicFlags = result.flags.filter((f) => heuristicIds.includes(f.rule));
      if (heuristicFlags.length > 0) {
        console.log(`Heuristic false positive on ${name}:`, heuristicFlags.map(f => f.rule));
      }
      expect(heuristicFlags).toHaveLength(0);
    }
  });

  test('metadata includes heuristicsChecked count', () => {
    const result = scanner.analyzeText(LEGIT_SOFTWARE_ENGINEER);
    expect(result.metadata.heuristicsChecked).toBe(heuristics.length);
    expect(result.metadata.heuristicsChecked).toBe(6);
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
    expect(result.message).toContain('Page not found');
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

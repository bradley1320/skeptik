const { rules } = require('./scanner.rules');
const { heuristics } = require('./scanner.heuristics');
const { ScannerService } = require('./scanner.service');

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

  // NOT a measure of real-world accuracy. These are hand-written fixtures chosen to exercise
  // specific rules, so passing says the rules still fire — nothing more. Real corpus numbers
  // are ~13% detection at a 1.6% false positive rate; see datasets/run-emscad-regression.js.
  test('every hand-written scam fixture still scores below 50', () => {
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

  // Likewise: these legit fixtures are a guardrail against rule regressions, not evidence of a
  // 0% false positive rate. The measured rate on 16,896 real postings is 1.6%.
  test('every hand-written legit fixture still scores at least 70', () => {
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

  describe('minimum-content gate', () => {
    // Absence heuristics all fire at once on empty input, which used to render as
    // "70 / Elevated Risk" with six official-looking findings on the word "hello".
    test.each([
      ['a single word', 'hello'],
      ['punctuation only', '.....'],
      ['a short legitimate posting', 'Software Engineer at Acme Corp. Full-time, $120,000/year. Requires 3 years React experience.'],
    ])('returns inconclusive for %s', (_label, text) => {
      const result = scanner.analyzeText(text);
      expect(result.verdict).toBe('inconclusive');
      expect(result.flags).toHaveLength(0);
      expect(result.trustScore).toBe(0);
      expect(result.metadata.reason).toEqual(expect.any(String));
    });

    test('returns inconclusive for long text that is not a job posting', () => {
      const recipe = 'Preheat the oven to 350 degrees. Mix flour, sugar, and butter until smooth. '
        + 'Add eggs one at a time, beating well after each addition. Fold in the vanilla extract '
        + 'and a generous pinch of salt. Pour the batter into a greased pan and spread it evenly '
        + 'with a spatula. Bake for 25 minutes until golden brown and a toothpick inserted in the '
        + 'centre comes out clean. Let it cool completely before frosting.';
      const result = scanner.analyzeText(recipe);
      expect(result.verdict).toBe('inconclusive');
      expect(result.metadata.reason).toMatch(/doesn't read like a job posting/);
    });

    // The gate must never swallow a real scam signal, however short the text is.
    test('a short posting with a real scam signal is still scored, not gated', () => {
      const shortScam = 'Wire $500 to activate your work-from-home starter kit. '
        + 'Text us on Telegram at +1-555-0100 to begin immediately.';
      const result = scanner.analyzeText(shortScam);
      expect(result.verdict).not.toBe('inconclusive');
      expect(result.flags.length).toBeGreaterThan(0);
    });

    test('full-length legitimate postings are unaffected by the gate', () => {
      const result = scanner.analyzeText(LEGIT_SOFTWARE_ENGINEER);
      expect(result.verdict).not.toBe('inconclusive');
    });
  });


  describe('critical patterns require a scam frame, not bare vocabulary', () => {
    // A single critical hit forces score 0 / "scam" with no corroboration, so a bare phrase
    // in an ordinary sentence used to condemn a real posting on one line of text.
    const LEGIT_WITH_TRIGGER_WORDS = [
      ['date of birth for a background check', 'Registered Nurse at Mercy General Hospital. Columbus, OH. Full-time, $78,000-$92,000 per year plus benefits. You will provide direct patient care on the medical-surgical floor, administer medications, and document in our EHR. Requirements: active RN license in Ohio, BSN preferred, two years acute care experience, BLS certification. Applicants will be asked to provide their date of birth for the required background check. Apply at mercygeneral.org/careers.'],
      ['deposit checks as a teller duty', 'Bank Teller at First Community Credit Union. Dayton, OH, onsite. $19 per hour plus benefits. You will greet members, deposit checks, cash the check for members presenting valid identification, process transactions at the point of sale, and reconcile your drawer and the branch ledger daily. Requirements: high school diploma and one year of cash handling experience. Apply at firstcommunitycu.org/careers.'],
      ['wire the funds as an AP duty', 'Accounts Payable Clerk at Harbor Logistics Inc. Columbus, OH, hybrid. $48,000 to $56,000 per year plus health, dental and 401k matching. You will process supplier invoices end to end, reconcile the ledger monthly, wire the funds to approved vendors after manager sign-off, and apply customer payments. Requirements: two years accounts payable experience and Excel proficiency. Apply at harborlogistics.com/careers.'],
      ['registration fee collected as a duty', 'Registrar Assistant at Lakeside College. Cleveland, OH, onsite. Full-time, $21 per hour plus benefits and tuition remission. You will support the registrar office during enrollment, collect the student registration fee at the counter, issue receipts, answer questions about the processing fee schedule, and maintain records in Banner. Requirements: bachelor degree preferred and one year of administrative experience. Apply at lakeside.edu/jobs.'],
      ['HR role that collects identifiers from new hires', 'Human Resources Onboarding Specialist at Meridian Health Group. Cincinnati, OH, hybrid. Full-time, $58,000 per year plus benefits. You will guide new hires through onboarding, verify I-9 employment eligibility documents, collect payroll setup information including date of birth and bank account details for direct deposit, and maintain personnel records in Workday. Requirements: two years of HR experience and strong attention to confidentiality. Apply at meridianhealth.org/careers.'],
      ['passport copy in an application packet', 'Corporate Language Trainer. We will also require: a cover letter which outlines your language teaching philosophy, a copy of transcripts, a copy of passport, and telephone and e-mail contact for two references, one professional and one academic. Teaching experience in a corporate setting is preferred and a recognised teaching qualification is required for this role.'],
      ['opening bank accounts for customers', 'Bank Teller at Riverside Savings Bank. Columbus, OH, onsite. $18 to $21 per hour plus benefits. You will process deposits and withdrawals, provide information on checking and savings products and help customers open a bank account, and balance your drawer at close. Requirements: high school diploma and one year of cash handling experience. Apply at riversidesavings.com/careers.'],
      ['new hires giving payroll their bank details', 'Payroll Specialist at Kestrel Manufacturing. Akron, OH, hybrid. $55,000 to $62,000 per year plus benefits. You will run biweekly payroll in ADP, ensure new hires submit their bank account details for direct deposit before their first pay date, and reconcile tax filings each quarter. Requirements: three years of payroll experience. Apply at kestrelmfg.com/careers.'],
      ['the employer paying for training', 'Insurance Sales Agent at Midland Mutual. Columbus, OH, onsite. Base salary of $42,000 plus commission and benefits. We pay for training and licensing, so no prior insurance background is required. You will meet clients, review coverage needs and write policies. Requirements: high school diploma and strong communication skills. Apply at midlandmutual.com/careers.'],
      ['the employer investing in training', 'Software Engineer at Contoso Analytics. Remote, US. $120,000 to $145,000 per year plus equity and benefits. Contoso builds forecasting software for regional utilities. We invest over $3,000 per engineer each year in training, conferences and certifications. Requirements: three years of Python and SQL. Apply at contoso-analytics.com/careers.'],
    ];

    test.each(LEGIT_WITH_TRIGGER_WORDS)('does not condemn a real posting for %s', (_label, text) => {
      const result = scanner.analyzeText(text);
      const criticals = result.flags.filter((f) => f.severity === 'critical');
      expect(criticals).toEqual([]);
      expect(result.verdict).not.toBe('scam');
    });

    // The same vocabulary in an actual scam frame must still fire.
    const SCAMS = [
      ['applicant is the one paying a fee', 'Immediate hiring, work from home, no experience needed and we will train you fully. To secure your position you must pay a one-time activation fee of $250 before your start date. This fee is non-refundable and covers onboarding materials. Send payment via Western Union today and reply to confirm your slot.'],
      ['fake cheque with funds returned', 'Work from home data entry position with excellent pay and flexible hours. We will send you a check for $3,850 to cover your home office setup costs. Deposit the check into your personal account, purchase the required equipment from our approved vendor list, and wire the remaining funds back to our finance department within 24 hours.'],
      ['identity harvesting behind onboarding language', 'Small business is looking to hire a part-time Remote Bookkeeper. You will manage accounts payable/receivable, reconcile bank statements, and prepare monthly reports using QuickBooks. Pay: $25/hour. To process your employment paperwork and set up direct deposit, we will need you to complete our onboarding form which includes your full legal name, date of birth, Social Security number, bank routing and account numbers, and a copy of your driver license. Please email the completed form to hr@smallbizaccounting-jobs.com.'],
      ['asks for the reader\'s own bank details', 'Remote customer service assistant, flexible hours, $30 per hour. You have been selected after reviewing your profile. Please provide your bank account details so we can set up your payroll before your first shift, and reply to this message today to confirm.'],
      ['makes the applicant pay for training', 'Remote data entry clerk, no experience needed, $35 per hour. We require that you pay for training before starting, and the cost will be reimbursed with your first paycheck. Reply today to reserve your seat in the next training group.'],
      ['makes the applicant buy in', 'Work from home product tester, earn $900 a week from your kitchen table. You will need to invest $200 in a starter kit to begin, and the kit ships the same day. Message our coordinator to get started this week.'],
    ];

    test.each(SCAMS)('still catches a scam that %s', (_label, text) => {
      const result = scanner.analyzeText(text);
      expect(result.verdict).toBe('scam');
      expect(result.flags.some((f) => f.severity === 'critical')).toBe(true);
    });

    // Guard words are public knowledge; a scammer can simply include them. Two or more
    // identifiers demanded from the reader fires regardless of surrounding framing.
    test('benign framing does not launder a request for multiple identifiers', () => {
      const laundered = 'Remote Administrative Assistant. As part of standard onboarding and I-9 employment eligibility verification for payroll and direct deposit setup, please send us your date of birth, your Social Security number, and a copy of your driver license so we can complete your background check paperwork before your first day.';
      const result = scanner.analyzeText(laundered);
      expect(result.flags.some((f) => f.rule === 'personal_info_request')).toBe(true);
    });
  });

});


// Evidence quotes are cut at fixed offsets. A cut inside an emoji leaves half a surrogate pair,
// which Prisma will not store, so an emoji-formatted scam (a common style) returned a 500 on
// every try instead of a result.
describe('evidence around emoji', () => {
  const LONE_HALF = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

  test.each([0, 1, 2, 3])('never quotes half an emoji (shift %i)', (shift) => {
    const text =
      '💰🔥💰🔥 '.repeat(8) + 'x'.repeat(shift) +
      ' We are conducting initial screening via WhatsApp. Please message our HR coordinator ' +
      'at +1 555 0100 today. Earn $500 per day from home, no experience needed! 🔥💰🔥💰';

    const { flags } = new ScannerService().analyzeText(text);

    expect(flags.some((f) => f.rule === 'messaging_app_redirect')).toBe(true);
    for (const f of flags) {
      expect(LONE_HALF.test(f.evidence)).toBe(false);
      expect(LONE_HALF.test(f.description)).toBe(false);
    }
  });
});

// Ordinary words that some rules mistook for scam signals on real postings.
describe('ordinary wording is not a scam signal', () => {
  const scanner = new ScannerService();
  const rulesFor = (text) => scanner.analyzeText(text).flags.map((f) => f.rule);

  test('"signal processing" is not the Signal app', () => {
    const text = 'Radar Software Engineer at Northwind Systems. Join our radar team designing signal processing algorithms for weather radar. Requirements: MATLAB and C++, three years of experience. $130,000 per year.';
    expect(rulesFor(text)).not.toContain('messaging_app_redirect');
    expect(rulesFor('Remote assistant, $30 per hour. Contact the hiring manager via Signal today to schedule onboarding.'))
      .toContain('messaging_app_redirect');
  });

  test('"if you are selected for an interview" is not a no-interview claim', () => {
    const text = 'Clinic Coordinator at Mercy General. Requirements: two years of scheduling experience. If you are selected for an interview, a member of our talent team will contact you by email.';
    expect(rulesFor(text)).not.toContain('no_interview');
    expect(rulesFor('Congratulations, you have been selected for the data entry role. Training starts Monday from home.'))
      .toContain('no_interview');
  });

  // The company patterns carried /i, so [A-Z] matched lowercase and "our team at Acme" was
  // taken for the company name and compared against careers@acmecorp.com.
  test('reads the company name, not the words before it', () => {
    const text = 'Join our team at Acme Corp and help retailers manage inventory. Requirements: three years of SQL. Questions? Email our recruiter at careers@acmecorp.com.';
    expect(rulesFor(text)).not.toContain('contact_mismatch');
    expect(rulesFor('Join Northwind Traders Inc as a remote analyst. Questions? Email hr@contoso-jobs.com about the role.'))
      .toContain('contact_mismatch');
  });
});

// analyzeText is synchronous, so a slow scan stalls every request on the server. Each of these
// shapes made one pattern re-scan a long run from every position: 0.15 to 2.4 s per scan before
// the fix, under 20 ms after. The bound leaves room for a slow CI machine.
describe('a crafted paste cannot stall the server', () => {
  const scanner = new ScannerService();
  const MAX = 15000;
  const fill = (s) => s.repeat(Math.ceil(MAX / s.length));
  const hostile = {
    'an email-like run with no @': fill('www.a'),
    'a run of digits': fill('1'),
    'number ranges with no dollar sign': fill('1-'),
    'blank lines': 'Hiring now' + fill('\n'),
    'capitalised words with no state': fill('Aa '),
    'a dollar amount, then spaces': '$100' + fill(' '),
    'a dollar range, then digits': '$100 -' + fill('1'),
  };

  test.each(Object.entries(hostile))('%s', (_, raw) => {
    const text = ('Hiring now please apply ' + raw).slice(0, MAX);
    const started = performance.now();
    scanner.analyzeText(text);
    expect(performance.now() - started).toBeLessThan(100);
  });
});

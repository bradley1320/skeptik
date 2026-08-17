const { toPublicScan, toPublicFlag, toPublicMetadata, PUBLIC_FLAG_LABELS } = require('./scanner.share');
const { rules } = require('./scanner.rules');
const { heuristics } = require('./scanner.heuristics');

// A stored scan of a posting that impersonates a named company. Every field here that could
// carry the employer's name is one that used to reach the public page.
const STORED_SCAN = {
  id: 'scan-1',
  trustScore: 0,
  verdict: 'SCAM',
  createdAt: new Date('2026-08-17T12:00:00Z'),
  flags: [
    {
      rule: 'contact_mismatch',
      severity: 'high',
      description: "Contact email domain (gmail.com) doesn't match the company mentioned (Northwind Systems)",
      evidence: '...careers at Northwind Systems Inc — reply to northwind.hr@gmail.com to apply...',
    },
    {
      rule: 'upfront_payment',
      severity: 'critical',
      description: 'Requires upfront payment: "pay a $250 activation fee"',
      evidence: '...Northwind Systems requires you to pay a $250 activation fee before...',
    },
  ],
  metadata: {
    analyzedAt: '2026-08-17T12:00:00Z',
    rulesChecked: 22,
    flagsFound: 2,
    // Legacy rows written by the deleted URL scraper can still hold the whole page.
    scrapedText: 'Northwind Systems Inc is hiring. Send payment to northwind.hr@gmail.com ...',
    inputUrl: 'https://northwind-systems-careers.example.com/apply',
  },
};

describe('shared scan sanitizer', () => {
  const shared = toPublicScan(STORED_SCAN);
  const serialized = JSON.stringify(shared);

  it('publishes no text taken from the posting', () => {
    // The single assertion that matters: the employer's name must not survive anywhere.
    expect(serialized).not.toMatch(/Northwind/i);
    expect(serialized).not.toMatch(/gmail\.com/i);
    expect(serialized).not.toMatch(/activation fee/i);
  });

  it('drops evidence from every flag', () => {
    for (const flag of shared.flags) {
      expect(flag).not.toHaveProperty('evidence');
    }
  });

  it('replaces interpolated descriptions with fixed labels', () => {
    const byRule = Object.fromEntries(shared.flags.map((f) => [f.rule, f]));
    expect(byRule.contact_mismatch.description).toBe(PUBLIC_FLAG_LABELS.contact_mismatch);
    expect(byRule.upfront_payment.description).toBe(PUBLIC_FLAG_LABELS.upfront_payment);
    expect(byRule.contact_mismatch.description).not.toMatch(/\(/);
  });

  it('still conveys the verdict, score and severities', () => {
    expect(shared.trustScore).toBe(0);
    expect(shared.verdict).toBe('SCAM');
    expect(shared.flags.map((f) => f.severity)).toEqual(['high', 'critical']);
  });

  it('drops metadata outside the allowlist, including legacy scraped page text', () => {
    expect(shared.metadata).toEqual({
      analyzedAt: '2026-08-17T12:00:00Z',
      rulesChecked: 22,
      flagsFound: 2,
    });
    expect(shared.metadata).not.toHaveProperty('scrapedText');
    expect(shared.metadata).not.toHaveProperty('inputUrl');
  });

  // Fail closed: a rule added later that nobody remembered to label must degrade to something
  // generic rather than falling through to the interpolated description.
  it('gives an unrecognised rule a generic label', () => {
    const flag = toPublicFlag({
      rule: 'rule_invented_next_year',
      severity: 'critical',
      description: 'Something specific about Northwind Systems',
      evidence: 'Northwind Systems',
    });
    expect(flag.description).toBe('Scam indicator detected');
    expect(JSON.stringify(flag)).not.toMatch(/Northwind/i);
  });

  it('normalizes an unexpected severity rather than passing it through', () => {
    expect(toPublicFlag({ rule: 'upfront_payment', severity: 'catastrophic' }).severity).toBe('medium');
  });

  it('handles a missing or malformed metadata object', () => {
    expect(toPublicMetadata(null)).toEqual({});
    expect(toPublicMetadata('nope')).toEqual({});
  });

  // Guards against silent drift: every shipped check should have a human-written label.
  it('has a label for every rule and heuristic currently defined', () => {
    const missing = [...rules, ...heuristics]
      .map((r) => r.id)
      .filter((id) => !PUBLIC_FLAG_LABELS[id]);
    expect(missing).toEqual([]);
  });
});

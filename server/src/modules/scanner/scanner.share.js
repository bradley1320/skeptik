/**
 * Sanitizer for publicly shared scan results.
 *
 * A shared link is the only surface where Skeptik's output reaches someone other than the
 * person who ran the scan, and it can name a real employer. `inputText` was already excluded
 * from the share payload, but that was not enough on its own:
 *
 *   - Every flag carries an `evidence` string built by extractEvidence(), which is the matched
 *     phrase plus 40 characters either side. A company name sitting anywhere in that window
 *     was published verbatim.
 *   - Flag descriptions interpolate the matched text, so they quoted the posting too. The
 *     contact_mismatch rule went further and named the company outright.
 *   - Legacy rows written by the deleted URL scraper may still hold the full scraped page in
 *     `metadata.scrapedText`, which was passed through untouched.
 *
 * Redacting company names was considered and rejected: no regex distinguishes "Northwind
 * Systems" from an ordinary capitalised phrase, so it would both leak and over-redact. Instead
 * nothing from the posting is published at all. A shared page shows the score, the verdict, and
 * which categories of indicator fired — enough to warn someone, with no text to republish.
 *
 * Both maps below are allowlists and both fail closed: an unrecognised rule id degrades to a
 * generic label, and an unrecognised metadata key is dropped. A rule added later cannot leak by
 * being forgotten here.
 */

const PUBLIC_FLAG_LABELS = {
  // Keyword rules
  urgency_language: 'Uses urgency or pressure tactics',
  unrealistic_salary: 'Advertises pay that is out of line with the role',
  personal_info_request: 'Asks for sensitive personal information',
  upfront_payment: 'Asks the applicant to pay money',
  wire_transfer: 'Involves wiring or transferring money',
  messaging_app_redirect: 'Moves contact to an outside messaging app',
  crypto_payment: 'Involves cryptocurrency payment',
  check_deposit_scam: 'Matches the fake-cheque pattern',
  defensive_language: 'Pre-empts doubt about legitimacy',
  unrealistic_bonus: 'Promises a large bonus on a short timeframe',
  vague_company: 'Describes the employer only in vague terms',
  generic_email: 'Uses a free email account rather than a company domain',
  no_interview: 'Offers the role with no interview',
  too_good_to_be_true: 'Combines high pay with minimal requirements',
  mlm_scheme: 'Matches multi-level marketing recruitment',
  money_mule: 'Matches money-mule recruitment',
  reshipping_scam: 'Matches a reshipping scheme',
  aggregator_middleman: 'Posted by a middleman rather than the employer',
  missing_requirements: 'States no qualifications or requirements',
  poor_formatting: 'Formatting inconsistent with a professional posting',
  suspicious_url: 'Links to a suspicious address',
  contact_mismatch: 'Contact details do not match the employer named',

  // Structural heuristics
  short_posting: 'Unusually short for a real posting',
  no_company_identifier: 'No company name, domain or legal entity given',
  no_job_duties: 'No description of the actual work',
  compensation_focus: 'Disproportionate focus on pay',
  no_location: 'No work location given',
  list_of_requirements_absent: 'No structured requirements or qualifications',
};

const VALID_SEVERITIES = new Set(['critical', 'high', 'medium', 'low']);
const PUBLIC_METADATA_KEYS = ['analyzedAt', 'rulesChecked', 'heuristicsChecked', 'flagsFound'];

/**
 * Reduce a stored flag to rule id, severity and a fixed label. Drops `evidence` and the
 * interpolated `description` entirely — those are the two fields that carried posting text.
 */
function toPublicFlag(flag) {
  if (!flag || typeof flag !== 'object') return null;
  return {
    rule: typeof flag.rule === 'string' ? flag.rule : 'unknown',
    severity: VALID_SEVERITIES.has(flag.severity) ? flag.severity : 'medium',
    description: PUBLIC_FLAG_LABELS[flag.rule] || 'Scam indicator detected',
  };
}

/** Copy only known-safe metadata keys. Anything else — scrapedText included — is dropped. */
function toPublicMetadata(metadata) {
  if (!metadata || typeof metadata !== 'object') return {};
  const safe = {};
  for (const key of PUBLIC_METADATA_KEYS) {
    if (metadata[key] !== undefined) safe[key] = metadata[key];
  }
  return safe;
}

/** Build the payload served at /api/shared/:token. */
function toPublicScan(scan) {
  return {
    id: scan.id,
    trustScore: scan.trustScore,
    verdict: scan.verdict,
    flags: Array.isArray(scan.flags) ? scan.flags.map(toPublicFlag).filter(Boolean) : [],
    metadata: toPublicMetadata(scan.metadata),
    createdAt: scan.createdAt,
  };
}

module.exports = { toPublicScan, toPublicFlag, toPublicMetadata, PUBLIC_FLAG_LABELS };

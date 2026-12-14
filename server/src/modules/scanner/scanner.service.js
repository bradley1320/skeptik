/**
 * Skeptik Scanner Service
 * Orchestrates rule checking, scoring, and verdict determination.
 */

const { rules } = require('./scanner.rules');
const { heuristics } = require('./scanner.heuristics');
const { stripLoneSurrogates } = require('../../utils/sanitize');

const SEVERITY_DEDUCTIONS = {
  low: 5,
  medium: 10,
  high: 20,
};

// Long inputs are the ReDoS vector: several rules use nested quantifiers, and analyzeText is
// synchronous, so a large adversarial paste blocks the event loop for the whole process.
// No real job posting comes close to this.
const MAX_TEXT_LENGTH = 15000;

// Rules quote the posting by slicing it at fixed offsets, and a slice can land inside an emoji,
// leaving half of a UTF-16 surrogate pair. Prisma refuses to store that ("unexpected end of hex
// escape"), so an emoji-formatted posting, a common scam style, used to return a 500 on every
// try. Drop any half-character here so no rule has to remember to.
function withWholeCharacters(flag) {
  const clean = (s) => (typeof s === 'string' ? stripLoneSurrogates(s) : s);
  return { ...flag, description: clean(flag.description), evidence: clean(flag.evidence) };
}

// Below this, there is not enough text to say anything meaningful about a posting.
const MIN_WORD_COUNT = 40;

// Checks that fire on the ABSENCE of something rather than the presence of a scam signal.
// Empty or off-topic input trips all of them at once, which is how "hello" used to score 70.
// They are evidence about completeness, never evidence of a scam on their own.
const ABSENCE_ONLY_CHECKS = new Set([
  'missing_requirements',
  'short_posting',
  'no_company_identifier',
  'no_job_duties',
  'no_location',
  'list_of_requirements_absent',
]);

// Vocabulary that any real job posting contains somewhere.
const JOB_POSTING_VOCABULARY = /\b(?:job|jobs|position|role|hiring|hire|career|employment|employer|employee|candidate|applicant|apply|application|resume|cv|interview|salary|wage|pay|paid|hourly|compensation|benefits|full[-\s]?time|part[-\s]?time|contract|freelance|internship|shift|schedule|responsibilities|duties|qualifications|requirements|experience|skills|team|company|department|manager|supervisor|staff|work|working|workplace|remote|onsite|on[-\s]?site|hybrid|recruiter|recruiting|onboarding|training)\b/i;

class ScannerService {
  /**
   * Analyze job posting text for scam indicators.
   * @param {string} text - Raw job posting text (max 15,000 characters)
   * @returns {object} ScanResult
   */
  analyzeText(text) {
    // Input validation
    if (typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('Text must be a non-empty string');
    }

    if (text.length > MAX_TEXT_LENGTH) {
      throw new Error(`Text exceeds maximum length of ${MAX_TEXT_LENGTH} characters`);
    }

    // Run all rules and heuristics against text
    const allChecks = [...rules, ...heuristics];
    const flags = [];
    for (const check of allChecks) {
      const result = check.check(text);
      if (result) {
        flags.push(withWholeCharacters(result));
      }
    }

    // If nothing but absence checks fired and the text does not read as a job posting,
    // we have no evidence either way. Say so instead of scoring the emptiness.
    // Any real scam signal (a substantive flag) overrides this, so short scams still score.
    const hasSubstantiveFlag = flags.some((f) => !ABSENCE_ONLY_CHECKS.has(f.rule));
    if (!hasSubstantiveFlag) {
      const insufficient = this._insufficientContentReason(text);
      if (insufficient) {
        return {
          trustScore: 0,
          verdict: 'inconclusive',
          flags: [],
          metadata: {
            inputType: 'text',
            analyzedAt: new Date().toISOString(),
            rulesChecked: rules.length,
            heuristicsChecked: heuristics.length,
            flagsFound: 0,
            reason: insufficient,
          },
        };
      }
    }

    // Compute score and verdict
    const { trustScore, verdict } = this._computeScore(flags);

    return {
      trustScore,
      verdict,
      flags,
      metadata: {
        inputType: 'text',
        analyzedAt: new Date().toISOString(),
        rulesChecked: rules.length,
        heuristicsChecked: heuristics.length,
        flagsFound: flags.length,
      },
    };
  }

  /**
   * Decide whether the text is too thin or too off-topic to analyze.
   * @param {string} text
   * @returns {string|null} Reason to show the user, or null if the text is analyzable.
   */
  _insufficientContentReason(text) {
    const wordCount = text.trim().split(/\s+/).filter(Boolean).length;

    if (wordCount < MIN_WORD_COUNT) {
      return `Only ${wordCount} word${wordCount === 1 ? '' : 's'} received. Paste the full job posting — at least ${MIN_WORD_COUNT} words — so there is something to analyze.`;
    }

    if (!JOB_POSTING_VOCABULARY.test(text)) {
      return "This doesn't read like a job posting. Paste the listing text itself, including the role, duties, and requirements.";
    }

    return null;
  }

  /**
   * Compute trust score and verdict from flags.
   * @param {Array} flags - Array of flag objects
   * @returns {{ trustScore: number, verdict: string }}
   */
  _computeScore(flags) {
    // Critical override: any critical flag forces score to 0 and verdict to "scam"
    const hasCritical = flags.some((f) => f.severity === 'critical');
    if (hasCritical) {
      return { trustScore: 0, verdict: 'scam' };
    }

    // Calculate deductions from non-critical flags
    let score = 100;
    for (const flag of flags) {
      const deduction = SEVERITY_DEDUCTIONS[flag.severity] || 0;
      score -= deduction;
    }

    // Compound penalty: multiple flags together are worse than the sum of parts
    // Only apply when there are medium+ severity flags (not just heuristic low flags)
    const mediumPlusFlags = flags.filter((f) => f.severity === 'medium' || f.severity === 'high');
    if (flags.length >= 3 && mediumPlusFlags.length >= 1) {
      score -= 15;
    }

    // Floor at 0
    score = Math.max(0, score);

    // Determine verdict based on thresholds
    let verdict;
    if (score >= 80) {
      verdict = 'safe';
    } else if (score >= 60) {
      verdict = 'suspicious';
    } else if (score >= 40) {
      verdict = 'likely_scam';
    } else {
      verdict = 'scam';
    }

    return { trustScore: score, verdict };
  }
}

module.exports = { ScannerService };

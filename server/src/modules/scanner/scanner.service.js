/**
 * Skeptik Scanner Service
 * Orchestrates rule checking, scoring, and verdict determination.
 */

const { rules } = require('./scanner.rules');
const { heuristics } = require('./scanner.heuristics');

const SEVERITY_DEDUCTIONS = {
  low: 5,
  medium: 10,
  high: 20,
};

const MAX_TEXT_LENGTH = 50000;

class ScannerService {
  /**
   * Analyze job posting text for scam indicators.
   * @param {string} text - Raw job posting text (max 50,000 characters)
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
        flags.push(result);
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

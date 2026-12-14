/**
 * Skeptik Scanner Heuristics Engine
 * Structural checks that analyze the *shape* of a posting rather than matching keywords.
 * Catches scams that use novel wording but still have structural tells.
 * Each heuristic has the same shape as a rule: { id, severity, check(text) } → flag object | null.
 */

const { EMAIL_WITH_DOMAIN } = require('./scanner.rules');

const US_STATE_ABBRS = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC',
];

const heuristics = [
  // 1. Text too short for a real job posting
  {
    id: 'short_posting',
    severity: 'low',
    check(text) {
      const wordCount = text.trim().split(/\s+/).length;
      if (wordCount < 50) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Posting is unusually short (${wordCount} words) — legitimate postings are more substantive`,
          evidence: `Word count: ${wordCount} (threshold: 50)`,
        };
      }
      return null;
    },
  },

  // 2. No company name, domain, or legal entity
  {
    id: 'no_company_identifier',
    severity: 'low',
    check(text) {
      // Legal entity suffixes
      if (/\b(?:Inc|LLC|Ltd|Corp|Co\.|GmbH|S\.?A\.?|Pty|PLC|LP|LLP|Group|Holdings|International|Solutions|Services|Technologies|Systems|Partners)\.?\b/i.test(text)) return null;

      // Domain extensions (standalone or in URLs/emails)
      if (/\.(?:com|org|io|net|edu|gov|co\.uk|app|dev)\b/i.test(text)) return null;

      // Email with non-generic domain
      const emailMatch = text.match(EMAIL_WITH_DOMAIN);
      if (emailMatch) {
        const domain = emailMatch[1].toLowerCase();
        const generic = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
        if (!generic.includes(domain)) return null;
      }

      // Named company in typical intro context: "at CompanyName", "about CompanyName",
      // "CompanyName is a...", "join CompanyName", "for CompanyName"
      // Matches 1-4 capitalized words that look like a proper noun company name
      if (/\b(?:at|about|join|for|with|from)\s+(?:[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]*){0,3})\s*(?:,|\.|\bis\b|\bwas\b|\bhas\b|\bare\b)/i.test(text)) return null;
      if (/\b[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]*){0,3}\s+(?:is\s+(?:a|the|one|at|an)\b|was\s+founded\b|specializes\b|provides?\b|offers?\b)/i.test(text)) return null;

      return {
        rule: this.id,
        severity: this.severity,
        description: 'No company name, domain, or legal entity identifier found',
        evidence: 'No company identifier found in posting',
      };
    },
  },

  // 3. No description of actual work
  {
    id: 'no_job_duties',
    severity: 'low',
    check(text) {
      const dutyPatterns = [
        /\bresponsibilit(?:y|ies)\b/i,
        /\bdut(?:y|ies)\b/i,
        /\byou will\b/i,
        /\byour role\b/i,
        /\btasks include\b/i,
        /\bjob description\b/i,
        /\bwhat you(?:'|')?ll do\b/i,
        /\bday to day\b/i,
        /\babout (?:the |this )?(?:role|position)\b/i,
        /\babout us\b/i,
        /\blooking for\b/i,
        /\bseeking\b/i,
        /\brequirements?\s*:/i,
        /\bqualifications?\s*:/i,
      ];
      for (const pattern of dutyPatterns) {
        if (pattern.test(text)) return null;
      }
      return {
        rule: this.id,
        severity: this.severity,
        description: 'No description of actual job duties or responsibilities',
        evidence: 'Missing keywords: responsibilities, duties, you will, your role, etc.',
      };
    },
  },

  // 4. Disproportionate focus on money
  {
    id: 'compensation_focus',
    severity: 'low',
    check(text) {
      const words = text.trim().split(/\s+/);
      const totalWords = words.length;
      if (totalWords === 0) return null;

      const moneyPattern = /^(?:\$|\bearn\b|\bpay\b|\bsalary\b|\bincome\b|\bcommission\b|\bbonus\b)$/i;
      const phrasePatterns = [
        /\bper\s+day\b/gi,
        /\bper\s+week\b/gi,
        /\bper\s+hour\b/gi,
      ];

      let moneyTokens = 0;
      for (const word of words) {
        if (moneyPattern.test(word.replace(/[^a-zA-Z$]/g, ''))) {
          moneyTokens++;
        }
      }

      // Count multi-word money phrases
      for (const pattern of phrasePatterns) {
        const matches = text.match(pattern);
        if (matches) moneyTokens += matches.length;
      }

      const ratio = moneyTokens / totalWords;
      if (ratio > 0.05) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Disproportionate focus on compensation (${(ratio * 100).toFixed(1)}% money-related words)`,
          evidence: `${moneyTokens} money tokens out of ${totalWords} total words (>${5}% threshold)`,
        };
      }
      return null;
    },
  },

  // 5. No geographic or work location specified
  {
    id: 'no_location',
    severity: 'low',
    check(text) {
      // Remote/hybrid/onsite keywords
      if (/\b(?:remote|hybrid|on-?site)\b/i.test(text)) return null;

      // US state abbreviations (require word boundary + 2 uppercase letters)
      const statePattern = new RegExp('\\b(' + US_STATE_ABBRS.join('|') + ')\\b');
      if (statePattern.test(text)) return null;

      // Common location patterns: "City, ST" or full state names
      // Starts only at the first of a run of capitalised words (see EMAIL_LOCAL in scanner.rules).
      if (/\b(?<!\b[A-Z][a-z]+\s+)[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*,\s*[A-Z]{2}\b/.test(text)) return null;

      // Country names
      if (/\b(?:United States|USA|Canada|United Kingdom|UK|Australia)\b/i.test(text)) return null;

      // "US-based" or similar
      if (/\bUS-based\b/i.test(text)) return null;

      return {
        rule: this.id,
        severity: this.severity,
        description: 'No work location specified (no city, state, remote, or hybrid mentioned)',
        evidence: 'No location identifiers found in posting',
      };
    },
  },

  // 6. No structured requirements/qualifications
  {
    id: 'list_of_requirements_absent',
    severity: 'low',
    check(text) {
      // Bullet points or numbered lists
      // The indent may not cross a line break: with \s, a run of blank lines was re-scanned
      // from every line start. Any bullet \s* found across lines also starts its own line.
      if (/^[^\S\r\n\u2028\u2029]*[-•]\s+\S/m.test(text)) return null;
      if (/^[^\S\r\n\u2028\u2029]*\d+\.\s+\S/m.test(text)) return null;

      // Qualification markers
      const qualPatterns = [
        /\byears?\s+of\s+experience\b/i,
        /\bdegree\b/i,
        /\bbachelor/i,
        /\bcertification\b/i,
        /\bqualifications?\b/i,
        /\brequirements?\b/i,
        /\bmaster(?:'?s)?\b/i,
        /\bskills?\s*(?:required|needed|preferred|include|:)\b/i,
        /\bexperience\s+(?:in|with|preferred|working)\b/i,
        /(?<!\bno\s+)\bexperience\s+required\b/i,
        /\bproficien(?:t|cy)\b/i,
        /\bknowledge\s+of\b/i,
        /\bmust\s+(?:have|be|possess)\b/i,
        /\bability\s+to\b/i,
        /\bfamiliar(?:ity)?\s+with\b/i,
        /\bstrong\s+(?:\w+\s+)?skills\b/i,
        /\bminimum\s+\d+/i,
        /\bpreferred\s+(?:skills|qualifications|experience)\b/i,
      ];
      for (const pattern of qualPatterns) {
        if (pattern.test(text)) return null;
      }

      return {
        rule: this.id,
        severity: this.severity,
        description: 'No structured requirements or qualifications listed',
        evidence: 'No bullet points, numbered lists, degree, certification, or experience requirements found',
      };
    },
  },
];

module.exports = { heuristics };

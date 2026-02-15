/**
 * ScamShield Scanner Rules Engine
 * 12 red flag rules for detecting scam job postings.
 * Each rule takes job posting text and returns a flag object or null.
 */

const rules = [
  {
    id: 'urgency_language',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\bapply\s+now\b/i,
        /\blimited\s+time\b/i,
        /\bact\s+fast\b/i,
        /\basap\b/i,
        /\bimmediately\b/i,
        /\bhurry\b/i,
        /\blimited\s+spots?\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Posting uses urgency tactics: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'unrealistic_salary',
    severity: 'high',
    check(text) {
      const patterns = [
        /\$\s*\d{1,3},?\d{3,}\s*\/?\s*(?:per\s+)?(?:week|wk)\b/i,
        /\$\s*\d{3,}\s*\/?\s*(?:per\s+)?(?:day|daily)\b/i,
        /\bsix\s+figures?\b[^.]*\bno\s+experience\b/i,
        /\bno\s+experience\b[^.]*\bsix\s+figures?\b/i,
        /\bearn\s+\$\s*\d{1,3},?\d{3,}\s*(?:from\s+home|weekly|per\s+week)\b/i,
        /\$\s*\d{1,3},?\d{3,}\s*(?:[-\/]\s*\$?\s*\d{1,3},?\d{3,}\s*)?(?:per\s+)?(?:week|wk)\b/i,
        /\bmake\s+\$\s*\d{1,3},?\d{3,}\s*(?:from\s+home|weekly|per\s+week|a\s+week)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Unrealistic salary claim detected: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'personal_info_request',
    severity: 'critical',
    check(text) {
      const patterns = [
        /\b(?:ssn|social\s+security(?:\s+number)?)\b/i,
        /\bbank\s+(?:account|details|information)\b/i,
        /\bcredit\s+card(?:\s+(?:number|info|information|details))?\b/i,
        /\b(?:send|provide|submit|share|give)\b[^.]{0,40}\b(?:id|passport|driver'?s?\s+licen[cs]e)\b/i,
        /\b(?:id|passport|driver'?s?\s+licen[cs]e)\b[^.]{0,40}\b(?:send|provide|submit|share|give|copy|upload)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Requests sensitive personal information: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'upfront_payment',
    severity: 'critical',
    check(text) {
      const patterns = [
        /\bpay\s+(?:for\s+)?(?:training|materials)\b/i,
        /\bbuy\s+(?:equipment|supplies|materials|starter\s+kit)\b/i,
        /\bprocessing\s+fee\b/i,
        /\bbackground\s+check\s+fee\b/i,
        /\bstarter\s+kit\s+cost\b/i,
        /\b(?:registration|application|enrollment)\s+fee\b/i,
        /\brequire[ds]?\s+(?:a\s+)?(?:deposit|payment|fee)\s+(?:before|upfront|in\s+advance)\b/i,
        /\b(?:deposit|payment|fee)\s+(?:required|needed)\s+(?:before|upfront|to\s+start|to\s+begin)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Requires upfront payment: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'vague_company',
    severity: 'medium',
    check(text) {
      const vaguePatterns = [
        /\ba\s+leading\s+company\b/i,
        /\bfast[- ]growing\s+company\b/i,
        /\btop\s+company\b/i,
        /\bwell[- ]known\s+(?:company|organization|firm)\b/i,
        /\breputable\s+(?:company|organization|firm)\b/i,
        /\bour\s+company\b(?![^.]*(?:inc|llc|ltd|corp|\.com))/i,
        /\bmajor\s+(?:company|corporation|firm)\b/i,
        /\binternational\s+(?:company|organization|firm)\b/i,
      ];
      for (const pattern of vaguePatterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Vague company description with no specific name: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'generic_email',
    severity: 'medium',
    check(text) {
      const emailPattern = /[\w.+-]+@(gmail|yahoo|hotmail|outlook)\.\w+/i;
      const match = text.match(emailPattern);
      if (match) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Uses a generic email provider (${match[1]}) instead of a company domain`,
          evidence: extractEvidence(text, match.index, match[0].length),
        };
      }
      return null;
    },
  },

  {
    id: 'no_interview',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\bguaranteed\s+(?:position|job|hire|employment)\b/i,
        /\bno\s+interview\b/i,
        /\bhired\s+immediately\b/i,
        /\bstart\s+right\s+away\b/i,
        /\bno\s+interview\s+(?:required|needed|necessary)\b/i,
        /\binstant(?:ly)?\s+hired?\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Promises hiring without proper process: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  {
    id: 'too_good_to_be_true',
    severity: 'high',
    check(text) {
      const lower = text.toLowerCase();
      const hasWorkFromHome =
        /\b(?:work\s+from\s+home|remote\s+work|work\s+remotely|home[- ]based)\b/i.test(text);
      const hasHighPay =
        /\$\s*\d{1,3},?\d{3,}|\bhigh\s+(?:pay|salary|income|earning)\b|\btop\s+(?:pay|salary)\b|\bsix\s+figures?\b/i.test(
          text
        );
      const hasNoExperience =
        /\bno\s+experience\s+(?:needed|required|necessary)\b|\bno\s+experience\b|\bno\s+skills?\s+(?:needed|required)\b/i.test(
          text
        );

      if (hasWorkFromHome && hasHighPay && hasNoExperience) {
        return {
          rule: this.id,
          severity: this.severity,
          description:
            'Combines work-from-home, high pay, and no experience needed — a common scam pattern',
          evidence: 'Multiple indicators: work from home + high pay + no experience required',
        };
      }
      return null;
    },
  },

  {
    id: 'missing_requirements',
    severity: 'low',
    check(text) {
      const requirementKeywords =
        /\b(?:qualifications?|requirements?|skills?|experience|degree|education|bachelor|master|certification|certified|must\s+have|required|preferred)\b/i;
      if (!requirementKeywords.test(text)) {
        return {
          rule: this.id,
          severity: this.severity,
          description: 'No job qualifications, skills, or experience requirements mentioned',
          evidence: 'No requirements section found in posting',
        };
      }
      return null;
    },
  },

  {
    id: 'poor_formatting',
    severity: 'low',
    check(text) {
      const issues = [];

      // Check excessive ALL CAPS (>30% of alphabetic characters)
      const alphaChars = text.replace(/[^a-zA-Z]/g, '');
      if (alphaChars.length > 20) {
        const upperChars = alphaChars.replace(/[^A-Z]/g, '');
        const capsRatio = upperChars.length / alphaChars.length;
        if (capsRatio > 0.3) {
          issues.push('excessive ALL CAPS');
        }
      }

      // Check excessive exclamation marks (>5)
      const exclamationCount = (text.match(/!/g) || []).length;
      if (exclamationCount > 5) {
        issues.push(`${exclamationCount} exclamation marks`);
      }

      // Check excessive emojis
      const emojiPattern =
        /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;
      const emojiCount = (text.match(emojiPattern) || []).length;
      if (emojiCount > 5) {
        issues.push(`${emojiCount} emojis`);
      }

      if (issues.length > 0) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Poor formatting detected: ${issues.join(', ')}`,
          evidence: issues.join('; '),
        };
      }
      return null;
    },
  },

  {
    id: 'suspicious_url',
    severity: 'medium',
    check(text) {
      // Check for URL shorteners
      const shortenerPattern =
        /(?:https?:\/\/)?(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|buff\.ly|adf\.ly|tiny\.cc)\/\S+/i;
      const shortenerMatch = text.match(shortenerPattern);
      if (shortenerMatch) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Contains a URL shortener which can hide the true destination: "${shortenerMatch[0]}"`,
          evidence: extractEvidence(text, shortenerMatch.index, shortenerMatch[0].length),
        };
      }

      // Check for mismatched domains (e.g., text says "Google" but links to different domain)
      const urlPattern = /https?:\/\/([a-zA-Z0-9.-]+)/gi;
      let urlMatch;
      while ((urlMatch = urlPattern.exec(text)) !== null) {
        const domain = urlMatch[1].toLowerCase();
        // Check if domain looks suspicious (very long subdomains, known phishing patterns)
        if (domain.split('.').length > 4) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `URL has an unusually complex domain structure: "${domain}"`,
            evidence: extractEvidence(text, urlMatch.index, urlMatch[0].length),
          };
        }
      }

      return null;
    },
  },

  {
    id: 'contact_mismatch',
    severity: 'medium',
    check(text) {
      // Extract email domain
      const emailMatch = text.match(/[\w.+-]+@([\w.-]+\.\w+)/i);
      if (!emailMatch) return null;

      const emailDomain = emailMatch[1].toLowerCase();

      // Skip generic email providers — that's handled by generic_email rule
      const genericProviders = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
      if (genericProviders.includes(emailDomain)) return null;

      // Extract company names mentioned in the text
      // Look for patterns like "Company: X", "at X", "X Inc", "X LLC", etc.
      const companyPatterns = [
        /(?:company|employer|organization|firm)\s*:\s*([A-Z][\w\s&]+?)(?:\s*[,.\n])/i,
        /(?:at|for|with|join)\s+([A-Z][\w\s&]{2,30}?)\s+(?:inc|llc|ltd|corp|co\b|group|global|international)/i,
        /([A-Z][\w\s&]{2,30}?)\s+(?:inc|llc|ltd|corp|co\b)\.?(?:\s|,|\.|\n|$)/i,
      ];

      for (const pattern of companyPatterns) {
        const companyMatch = text.match(pattern);
        if (companyMatch) {
          const companyName = companyMatch[1].trim().toLowerCase().replace(/\s+/g, '');
          const emailDomainBase = emailDomain.split('.')[0].toLowerCase();

          // If the company name and email domain are clearly different
          if (
            companyName.length > 2 &&
            emailDomainBase.length > 2 &&
            !emailDomainBase.includes(companyName) &&
            !companyName.includes(emailDomainBase)
          ) {
            return {
              rule: this.id,
              severity: this.severity,
              description: `Contact email domain (${emailDomain}) doesn't match the company mentioned (${companyMatch[1].trim()})`,
              evidence: `Company: "${companyMatch[1].trim()}", Email: "${emailMatch[0]}"`,
            };
          }
        }
      }

      return null;
    },
  },
];

/**
 * Extract a snippet of evidence text around a match.
 * Returns up to 100 characters centered on the match.
 */
function extractEvidence(text, matchIndex, matchLength) {
  const contextChars = 40;
  const start = Math.max(0, matchIndex - contextChars);
  const end = Math.min(text.length, matchIndex + matchLength + contextChars);
  let snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
  if (start > 0) snippet = '...' + snippet;
  if (end < text.length) snippet = snippet + '...';
  return snippet;
}

module.exports = { rules };

/**
 * Skeptik Scanner Rules Engine
 * 20 red flag rules for detecting scam job postings.
 * Each rule takes job posting text and returns a flag object or null.
 */

// ── Guards for `critical` patterns ───────────────────────────────────────────
// A single critical hit forces trustScore 0 / verdict "scam" with no corroboration
// (see _computeScore in scanner.service.js). That override is what drives detection of
// modern scams, so it stays — but it means any critical pattern matching bare vocabulary
// can be triggered by one ordinary sentence in a real posting. These helpers require the
// scam *frame* (someone asking the applicant to hand over money or documents) rather than
// the vocabulary alone, and stand down in contexts where the phrase is normal HR practice.

// Asking for identity documents is routine once an offer exists or a check is underway.
// Includes visa and relocation paperwork: roles abroad legitimately need passport copies.
const BENIGN_ID_CONTEXT = /\b(?:background\s+(?:check|screening|investigation)|criminal\s+(?:record|history)|i-?9\b|e-?verify|employment\s+eligibility|right\s+to\s+work|work\s+authoriz|onboarding|new[- ]hire\s+paperwork|drug\s+(?:test|screen)|reference\s+check|payroll|benefits\s+enrollment|upon\s+hire|once\s+hired|if\s+hired|after\s+(?:an?\s+)?(?:offer|hire)|conditional\s+offer|equal\s+opportunity|eeo\b|visa|work\s+permit|residence\s+permit|relocation|sponsorship|immigration|apostille|notari[sz]ed|degree\s+certificate|diploma)\b/i;

// A document checklist for an application. Deliberately excludes "resume"/"CV": scams ask for
// those alongside ID all the time. Transcripts, references and a cover letter are a different
// signal — nobody harvesting identities also wants two academic references.
const APPLICATION_PACKET = /\b(?:cover\s+letter|transcripts?|references?|letters?\s+of\s+recommendation|writing\s+sample|portfolio|teaching\s+philosophy|statement\s+of\s+purpose)\b/i;

// Identity documents inside an application packet are ordinary; used for the passport rule.
const BENIGN_ID_OR_PACKET = new RegExp(`${BENIGN_ID_CONTEXT.source}|${APPLICATION_PACKET.source}`, 'i');

// Money-transfer brands also appear when a company describes the industry it operates in
// ("we integrate with transfer operators like Western Union") rather than instructing payment.
const MONEY_INDUSTRY_CONTEXT = /\b(?:operators?|providers?|companies|competitors?|industry|remittance|fintech|payment\s+platforms?|integrat|partners?\s+(?:include|such)|clients?\s+(?:include|such))\b/i;

// Handling money is the job itself for tellers, bookkeepers, cashiers and AP/AR clerks.
const BENIGN_MONEY_CONTEXT = /\b(?:teller|cashier|bookkeep|account(?:s|ing)\s+(?:payable|receivable)|accounts\s+clerk|bank\s+branch|reconcil|ledger|invoice|customer\s+payments?|process\s+transactions?|point\s+of\s+sale|direct\s+deposit|pay\s?check|payroll)\b/i;

// The applicant is being asked to hand something over. "you" alone is useless here — every
// posting says "you will" — so this needs the applicant tied to a paying/sending verb.
const APPLICANT_PAYS = /\b(?:you|your|applicants?|candidates?|employees?|new\s+hires?)\s+(?:\w+\s+){0,4}?(?:pay|pays|paying|send|sends|sending|submit|submits|remit|cover|covers|purchase|purchases|responsible\s+for)\b|\b(?:must|required\s+to|need\s+to|have\s+to|asked\s+to|obligated\s+to)\s+(?:\w+\s+){0,3}?(?:pay|send|submit|remit|purchase|cover|wire)\b|\bnon[- ]?refundable\b/i;

// The employer is the one paying: "We pay for training and licensing", "We invest over $3,000
// per engineer each year in training". Each of those sentences alone scored a real posting
// 0 / Critical Risk. Used as a lookbehind, so it only covers the employer as the verb's own
// subject; "we require that you pay for training" still fires.
const EMPLOYER_AS_PAYER = String.raw`(?<!\b(?:we|we'll|company|employer)(?:\s+(?:will|also|fully|gladly|happily|even|can|do|would))*\s+)`;

// The bank account belongs to someone else: "help customers open a bank account", "ensure new
// hires submit their bank account details". Scams ask for the reader's own.
const OTHER_PEOPLES_ACCOUNT = String.raw`\b(?:their|his|her|customers?|clients?|members?|employees|new\s+hires|patients?|borrowers?|account\s+holders?)\b`;

// Collecting or processing a fee on the employer's behalf is a duty, not a demand.
const FEE_AS_DUTY = /\b(?:collect|collects|collecting|receive|receives|receiving|handle|handles|handling|issue|issues|issuing|refund|refunds|waive|waived|post|posts|record|records|reconcile|answer\s+questions)\b/i;

// ── Linear-time building blocks ──────────────────────────────────────────────
// analyzeText is synchronous, so one slow regex stalls every request on the server. A
// pattern that can begin anywhere inside a long run of its own characters, like
// [\w.+-]+@ inside "1.1.1.1..." with no @, retries from each position and scans to the
// end of the run every time: a crafted 15,000-character paste took 1.5 s. Starting only
// where the run starts keeps the same matches, since any match from inside a run also
// exists from its start, and makes each run cost one pass.
// The part of an email address before the @.
const EMAIL_LOCAL = String.raw`(?<![\w.+-])[\w.+-]+`;
const EMAIL_WITH_DOMAIN = new RegExp(String.raw`${EMAIL_LOCAL}@([\w.-]+\.\w+)`, 'i');
const GENERIC_PROVIDER_EMAIL = new RegExp(String.raw`${EMAIL_LOCAL}@(gmail|yahoo|hotmail|outlook)\.\w+`, 'i');

const REQUEST_VERB = /\b(?:send|submit|provide|share|email|text|forward|upload|give|pay|purchase|buy|deposit|wire|transfer|remit|required?|must|need(?:ed)?|asked)\b/i;

/**
 * True when `pattern` appears within `window` characters either side of a match — used to
 * decide whether a bare phrase sits inside a scam frame or an ordinary one.
 * `omitMatch` blanks the matched span first, so a guard cannot be satisfied by a word that
 * is part of the phrase it is guarding (e.g. "processing" inside "processing fee").
 */
function nearMatch(text, index, length, pattern, window = 120, omitMatch = false) {
  const start = Math.max(0, index - window);
  const end = Math.min(text.length, index + length + window);
  let slice = text.slice(start, end);
  if (omitMatch) {
    const relStart = index - start;
    slice = slice.slice(0, relStart) + ' ' + slice.slice(relStart + length);
  }
  return pattern.test(slice);
}

/**
 * Run guarded patterns: each entry is either a RegExp (already specific enough to stand
 * alone) or { re, requires, excludes, window } for the bare-vocabulary ones.
 * Returns the first match that survives its guards.
 */
function matchGuarded(text, entries) {
  for (const entry of entries) {
    const { re, requires, excludes, window, keepMatch } = entry instanceof RegExp ? { re: entry } : entry;
    const match = text.match(re);
    if (!match) continue;
    // Exclusions blank the matched span by default so a guard cannot be satisfied by a word
    // inside the phrase it guards. keepMatch opts out, for cases where the disambiguating
    // word is part of the match ("transfer operators like Western Union").
    if (excludes && nearMatch(text, match.index, match[0].length, excludes, window, !keepMatch)) continue;
    if (requires && !nearMatch(text, match.index, match[0].length, requires, window)) continue;
    return match;
  }
  return null;
}

const rules = [
  {
    id: 'urgency_language',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\bstart\s+today\b/i,
        /\blimited\s+time\b/i,
        /\bact\s+fast\b/i,
        /\bhurry\b/i,
        /\blimited\s+spots?\b/i,
        /\bfilling\s+(?:up\s+)?fast\b/i,
        /\bfirst\s+come\b/i,
        /\bwon'?t\s+last\b/i,
        /\bdon'?t\s+miss\b/i,
        /\bdon'?t\s+(?:let\s+(?:this|the)\s+)?(?:opportunity|chance)\s+pass\b/i,
        /\bexpires?\s+(?:in\s+)?\d+\s+hours?\b/i,
        /\btime[- ]sensitive\b/i,
        /\bthis\s+(?:week|opportunity)\s+(?:only|won'?t\s+last)\b/i,
        /\bbefore\s+(?:it'?s?\s+)?(?:too\s+late|gone|positions?\s+fill)\b/i,
        /\bget\s+started\s+right\s+now\b/i,
        /\bpositions?\s+(?:are\s+)?(?:still\s+)?available\b/i,
        /\burgently\s+(?:required|needed|hiring|looking)\b/i,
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
      // Dollar amount helper: matches $1000, $1,000, $1000.00, $2,500.00
      // Reusable fragment: \$\s*\d{1,3}[,\d]*(?:\.\d{1,2})?
      const patterns = [
        /\$\s*\d{1,3}[,\d]*(?:\.\d{1,2})?\s*(?:\/\s*)?(?:per\s+|a\s+)?(?:week|wk)\b/i,
        /\$\s*\d{3}[,\d]*(?:\.\d{1,2})?\s*(?:\/\s*)?(?:per\s+|a\s+)?(?:day|daily)\b/i,
        /\bsix\s+figures?\b[^.]*\bno\s+experience\b/i,
        /\bno\s+experience\b[^.]*\bsix\s+figures?\b/i,
        // "earn/make [over|up to] $X [a|per] week" — flexible verb + modifier + time
        /\b(?:earn|make|earning|making)\s+(?:over\s+|up\s+to\s+)?\$\s*\d{1,3}[,\d]*(?:\.\d{1,2})?\s*(?:[-–]\s*(?:\$\s*)?\d{1,3}[,\d]*(?:\.\d{1,2})?\s*)?(?:from\s+home|weekly|per\s+week|a\s+week|per\s+day|a\s+day|daily)\b/i,
        // $X-$Y or $X to $Y per week/day (with decimal support)
        /\$\s*\d{1,3}[,\d]*(?:\.\d{1,2})?\s*(?:[-–]\s*(?:\$\s*)?|to\s+(?:\$\s*)?)\d{1,3}[,\d]*(?:\.\d{1,2})?\s*(?:(?!\d)\w+\s+)?(?:per\s+|a\s+)?(?:week|wk|day|daily)\b/i,
        /\bmake\s+(?:over\s+|up\s+to\s+)?\$\s*\d{1,3}[,\d]*(?:\.\d{1,2})?\s*(?:from\s+home|weekly|per\s+week|a\s+week)\b/i,
        // High hourly + no experience combo
        /\bno\s+experience\b[\s\S]{0,200}\$\s*[3-9]\d\s*(?:[-–\/]\s*(?:\$\s*)?\d+\s*)?(?:per\s+)?(?:hour|hr)\b/i,
        /\$\s*[3-9]\d\s*(?:[-–\/]\s*(?:\$\s*)?\d+\s*)?(?:per\s+)?(?:hour|hr)\b[\s\S]{0,200}\bno\s+experience\b/i,
        // Dollar sign AFTER number: "100-500$ per day", "1000$ per week"
        /\b\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s*(?:[-–]\s*\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s*)?\$\s*(?:per\s+|a\s+)?(?:day|daily|week|wk)\b/i,
        // "Daily/weekly earning" BEFORE dollar amount
        /\b(?:daily|weekly|per\s+day)\s+(?:earning|income|pay|wage|salary)s?\b[^.]{0,40}\$\s*\d+/i,
        // "Earn X per day" with flexible dollar placement
        /\bearn\s+(?:\$\s*)?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?(?:\s*[-–]\s*(?:\$\s*)?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)*\s+(?:per\s+|a\s+)?(?:day|daily)\b/i,
        // Written-out dollar word: "500 dollars daily", "200 USD per day"
        /\b\d{3,}\s+(?:dollars?|USD)\s*(?:per\s+|a\s+)?(?:day|daily|week|weekly)\b/i,
        // "Get/receive [biggest] cash" + amount per day/week
        /\$\s*\d{3}[,\d]*(?:\.\d{1,2})?\s+(?:\w+\s+)?(?:per\s+|a\s+|each\s+)?(?:day|daily|week)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Unrealistic salary claim detected: "${match[0].slice(0, 80)}"`,
            evidence: extractEvidence(text, match.index, Math.min(match[0].length, 80)),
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
        // SSN only when explicitly requesting it (not in "background check" context)
        /\b(?:send|provide|submit|share|give|need|require)\b[^.]{0,80}\b(?:ssn|social\s+security\s+number)\b/i,
        /\b(?:ssn|social\s+security\s+number)\b[^.]{0,80}\b(?:send|provide|submit|share|give)\b/i,
        new RegExp(
          String.raw`\b(?:send|provide|submit|share|give|need)\b(?:(?!${OTHER_PEOPLES_ACCOUNT})[^.]){0,80}\bbank\s+(?:account|details|routing)\b`,
          'i'
        ),
        /\b(?:send|provide|submit|share|give|need)\b[^.]{0,80}\bcredit\s+card\s+(?:number|info|information|details)\b/i,
        /\b(?:send|provide|submit|share|give)\b[^.]{0,80}\brouting\s+number\b/i,
        // Bare identity vocabulary. A real posting saying "applicants will be asked for their
        // date of birth for the required background check" scored 0 / Critical Risk on this
        // one sentence, so each now needs a request aimed at the applicant and stands down
        // inside ordinary hiring contexts.
        { re: /\bdate\s+of\s+birth\b/i, requires: REQUEST_VERB, excludes: BENIGN_ID_CONTEXT },
        { re: /\b(?:DOB|d\.o\.b\.)\b/, requires: REQUEST_VERB, excludes: BENIGN_ID_CONTEXT },
        {
          re: /\bgovernment[- ]issued\s+(?:id|photo\s+id|identification)\b/i,
          requires: REQUEST_VERB,
          excludes: BENIGN_ID_CONTEXT,
          window: 300,
        },
        {
          re: /\bcopy\s+of\s+(?:your\s+)?(?:id|passport|driver'?s?\s+licen[cs]e|photo\s+id)\b/i,
          requires: REQUEST_VERB,
          excludes: BENIGN_ID_OR_PACKET,
          window: 300,
        },
        {
          re: /\bphoto\s+of\s+(?:your\s+)?(?:id|passport|driver'?s?\s+licen[cs]e)\b/i,
          requires: REQUEST_VERB,
          excludes: BENIGN_ID_CONTEXT,
          window: 300,
        },
        /\bcomment\s+(?:below\s+)?(?:with\s+)?your\s+(?:name|phone|number)\b/i,
      ];

      // Aggravating check, run BEFORE the guards above. Those guards stand down inside
      // ordinary hiring language — but a scammer can simply write that language, and they do:
      // "to process your employment paperwork and set up direct deposit, complete our
      // onboarding form which includes your date of birth, Social Security number, bank
      // routing and account numbers, and a copy of your driver's licence."
      // Every guard word there is benign. What is not benign is the shopping list. A real
      // posting does not enumerate identifiers; it collects them in an HR system after hire.
      // So two or more distinct sensitive items in one posting fires regardless of framing.
      const SENSITIVE_ITEMS = [
        [/\b(?:ssn|social\s+security\s+number)\b/i, 'Social Security number'],
        [/\bdate\s+of\s+birth\b|\b(?:DOB|d\.o\.b\.)\b/i, 'date of birth'],
        [/\bbank\s+(?:account|routing|details)\b|\brouting\s+number\b/i, 'bank account details'],
        [/\bcredit\s+card\s+(?:number|info|information|details)\b/i, 'credit card details'],
        [/\b(?:copy|photo|picture|scan)\s+of\s+(?:your\s+)?(?:id|passport|driver'?s?\s+licen[cs]e|photo\s+id)\b|\bgovernment[- ]issued\s+(?:id|photo\s+id|identification)\b/i, 'identity document'],
        [/\bmother'?s?\s+maiden\s+name\b/i, "mother's maiden name"],
      ];
      // The items must be demanded FROM the reader. An HR or payroll role legitimately lists
      // the same identifiers as things it collects from new hires on the employer's behalf —
      // the tell is that such a posting never says "your date of birth".
      const SECOND_PERSON_REQUEST = /\byour\b|\byou\s+(?:to\s+)?(?:provide|send|submit|complete|email|fill|upload|share|forward)\b/i;
      const found = SENSITIVE_ITEMS.filter(([re]) => re.test(text));
      if (found.length >= 2) {
        const first = text.match(found[0][0]);
        const addressedToReader = nearMatch(text, first.index, first[0].length, SECOND_PERSON_REQUEST, 200);
        if (addressedToReader) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Requests multiple sensitive identifiers in one posting (${found.map(([, label]) => label).join(', ')}) — legitimate employers collect these after hire, not in a job ad`,
            evidence: extractEvidence(text, first.index, first[0].length),
          };
        }
      }

      const match = matchGuarded(text, patterns);
      if (match) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Requests sensitive personal information: "${match[0]}"`,
          evidence: extractEvidence(text, match.index, match[0].length),
        };
      }
      return null;
    },
  },

  {
    id: 'upfront_payment',
    severity: 'critical',
    check(text) {
      const patterns = [
        new RegExp(String.raw`${EMPLOYER_AS_PAYER}\bpay\s+(?:for\s+)?(?:training|materials)\b`, 'i'),
        /\bbuy\s+(?:equipment|supplies|materials|starter\s+kit)\b/i,
        // Fee vocabulary alone also describes duties ("process customer registration fees"),
        // so require the applicant to be the one paying.
        { re: /\bprocessing\s+fee\b/i, requires: APPLICANT_PAYS, excludes: FEE_AS_DUTY },
        /\bstarter\s+kit\s+cost\b/i,
        {
          re: /\b(?:registration|application|enrollment)\s+fee\b/i,
          requires: APPLICANT_PAYS,
          excludes: FEE_AS_DUTY,
        },
        /\brequire[ds]?\s+(?:a\s+)?(?:deposit|payment|fee)\s+(?:before|upfront|in\s+advance)\b/i,
        /\b(?:deposit|payment|fee)\s+(?:required|needed)\s+(?:before|upfront|to\s+start|to\s+begin)\b/i,
        /\b(?:pay|send|submit)\b[^.]{0,40}\$\s*\d+\s*(?:fee|deposit|payment)\b/i,
        // Training/course/certification fees in job postings
        /\b(?:training|course|certification|program)\s+fee\s*(?:(?::|of)\s*)?\$\s*\d+/i,
        /\$\s*\d+[^.]{0,30}\b(?:training|course|certification)\s+fee\b/i,
        /\b(?:training|course)\s+(?:cost|investment|price)\s*(?:(?::|of)\s*)?\$\s*\d+/i,
        // "deposit of $X" or "deposit: $X" (not salary deposit)
        /\b(?:security\s+)?deposit\s+(?:of|:)\s*\$\s*\d+/i,
        // "activation fee" / "one-time fee" to access job
        {
          re: /\b(?:activation|one[- ]time)\s+(?:fee|cost)\b/i,
          requires: APPLICANT_PAYS,
          excludes: FEE_AS_DUTY,
        },
        // "Bring" + dollar amount: "must bring $700"
        /\bbring\s+(?:a\s+)?\$\s*\d+\s*(?:fee|deposit|payment|cash)\b/i,
        // "Unlock" with payment context
        /\bunlock\b[^.]{0,80}\$\s*\d+/i,
        /\$\s*\d+[^.]{0,80}\bunlock\b/i,
        // Invest + dollar amount in hiring/job context (not general business investment)
        new RegExp(
          String.raw`${EMPLOYER_AS_PAYER}\b(?:invest|purchase)\b[^.]{0,40}\$\s*\d+[^.]{0,40}\b(?:background|start|begin|training|kit|fee)\b`,
          'i'
        ),
      ];
      const match = matchGuarded(text, patterns);
      if (match) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Requires upfront payment: "${match[0]}"`,
          evidence: extractEvidence(text, match.index, match[0].length),
        };
      }
      return null;
    },
  },

  // ── NEW: Wire transfer / money wiring ──────────────────────────────────────
  {
    id: 'wire_transfer',
    severity: 'critical',
    check(text) {
      const patterns = [
        // Western Union / MoneyGram only in payment instruction context (not as client names
        // or as the sector an employer describes itself as working in)
        {
          re: /\b(?:send|pay|transfer|wire)\b[^.]{0,60}\b(?:western\s+union|money\s*gram)\b/i,
          excludes: MONEY_INDUSTRY_CONTEXT,
          keepMatch: true,
        },
        {
          re: /\b(?:via|through|using)\s+(?:western\s+union|money\s*gram)\b/i,
          excludes: MONEY_INDUSTRY_CONTEXT,
          keepMatch: true,
        },
        // Wiring funds is a genuine duty in finance and AP roles, so stand down there.
        {
          re: /\bwire\s+(?:the\s+)?(?:funds?|money|remaining|rest)\s+(?:to|back|via)\b/i,
          excludes: BENIGN_MONEY_CONTEXT,
        },
        { re: /\bwire\s+(?:it|them)\s+(?:to|back)\b/i, excludes: BENIGN_MONEY_CONTEXT },
        {
          re: /\bsend\s+(?:the\s+)?(?:remaining|rest)\s+(?:funds?|money|amount)\b/i,
          excludes: BENIGN_MONEY_CONTEXT,
        },
      ];
      const match = matchGuarded(text, patterns);
      if (match) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Involves wire transfer or money wiring: "${match[0]}"`,
          evidence: extractEvidence(text, match.index, match[0].length),
        };
      }
      return null;
    },
  },

  // ── NEW: Messaging app redirect ────────────────────────────────────────────
  {
    id: 'messaging_app_redirect',
    severity: 'high',
    check(text) {
      // "signal" is also ordinary engineering vocabulary: "Join our radar team designing signal
      // processing algorithms" was flagged high as a Signal redirect. The app never comes
      // before these nouns, so the word stands down when one follows it.
      const SIGNAL_APP = String.raw`signal\b(?![\s-]+(?:processing|processors?|integrity|chains?|analysis|analytics|intelligence|flow|paths?|strength|quality|detection|conditioning|generat\w*|engineer\w*|levels?|to[\s-]noise|boost\w*))`;
      const APP = String.raw`(?:telegram|whatsapp|whats\s*app|${SIGNAL_APP})`;
      const patterns = [
        new RegExp(String.raw`\b(?:contact|add|message|reach|text|chat\s+with|join)\b[^.]{0,60}\b${APP}\b`, 'i'),
        new RegExp(String.raw`\b${APP}\b[^.]{0,60}\b(?:contact|add|message|reach|text)\b`, 'i'),
        /\b(?:telegram|whatsapp|whats\s*app)\s*(?:@|:)\s*\S+/i,
        new RegExp(String.raw`(?:@\w+)\s*(?:on\s+)?${APP}\b`, 'i'),
        new RegExp(String.raw`\bon\s+${APP}\b`, 'i'),
        new RegExp(String.raw`\bvia\s+${APP}\b`, 'i'),
        // SMS recruitment patterns: "text yes", "reply interested"
        /\btext\s+(?:yes|interested|me|us|now|start|apply)\b/i,
        /\breply\s+(?:yes|interested|now|start)\b/i,
        // Raw phone numbers in TEXT (not call) context — calling a recruiter is normal
        /\b(?:text|sms|message)\b[^.]{0,60}\(?\d{3}\)?[\s.~-]?\d{3}[\s.~-]?\d{4}\b/i,
        /\(?\d{3}\)?[\s.~-]?\d{3}[\s.~-]?\d{4}\b[^.]{0,60}\b(?:to\s+apply|for\s+(?:more\s+)?info|to\s+start)\b/i,
        // Broaden "text" to catch "texting their/your [info]"
        /\btext(?:ing)?\s+(?:your|their|the)\s+(?:name|info|number|resume)\b/i,
        // "Send a direct message"
        /\bsend\s+(?:a\s+)?(?:direct\s+)?message\b/i,
        // "DM" patterns
        /\b(?:DM|direct\s+message)\s+(?:us|me|for)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Redirects communication to messaging app: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  // ── NEW: Cryptocurrency payment ────────────────────────────────────────────
  {
    id: 'crypto_payment',
    severity: 'high',
    check(text) {
      const patterns = [
        /\b(?:pay(?:ment|ments)?|paid|salary|compensation|earn(?:ings?)?)\b[^.]{0,60}\b(?:crypto(?:currency)?|bitcoin|btc|ethereum|eth|usdt|tether)\b/i,
        /\b(?:crypto(?:currency)?|bitcoin|btc|ethereum|eth|usdt|tether)\b[^.]{0,60}\b(?:pay(?:ment|ments)?|paid|transfer|deposit|send)\b/i,
        /\bvia\s+(?:crypto(?:currency)?|bitcoin|btc|ethereum)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Payment involves cryptocurrency: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  // ── NEW: Check deposit scam ────────────────────────────────────────────────
  {
    id: 'check_deposit_scam',
    severity: 'critical',
    check(text) {
      const patterns = [
        // "deposit checks" and "cash the check" are duties for tellers, cashiers and
        // bookkeepers, so these stand down when the posting is about handling money for a
        // living rather than the applicant banking a cheque sent to them.
        { re: /\bdeposit\s+(?:the\s+)?(?:check|cheque)\b/i, excludes: BENIGN_MONEY_CONTEXT },
        { re: /\bcash\s+(?:the\s+)?(?:check|cheque)\b/i, excludes: BENIGN_MONEY_CONTEXT },
        {
          re: /\b(?:send|receive|get|deposit|cash)\s+(?:a\s+|the\s+|your\s+)?(?:check|cheque)\b/i,
          excludes: BENIGN_MONEY_CONTEXT,
        },
        /\bcheck\s+(?:in\s+)?advance\b/i,
        { re: /\breceive\s+(?:a\s+|your\s+)?(?:first\s+)?check\b/i, excludes: BENIGN_MONEY_CONTEXT },
        /\bkeep\s+\$\s*\d+\s*(?:as\s+)?(?:your|payment|pay|salary|commission)\b/i,
        // Equipment purchase scam: "send you a check" + buy equipment + return remaining
        /\bsend\s+(?:you\s+)?(?:a\s+)?(?:check|cheque)\b[^.]*\b(?:purchase|buy|cover)\b/i,
        { re: /\bcertified\s+(?:check|cheque)\b/i, excludes: BENIGN_MONEY_CONTEXT },
        /\badvance\s+payment\s+via\s+(?:certified\s+)?(?:check|cheque)\b/i,
        // The "keep some, send the rest back" instruction — the core of the fake-cheque
        // scam. Kept broad, but not when it describes handling company funds as a duty.
        {
          re: /\b(?:return|send\s+back|forward)\s+(?:any\s+)?(?:remaining|unused|leftover|rest\s+of\s+(?:the\s+)?)\s*(?:funds?|money|balance|amount)\b/i,
          excludes: BENIGN_MONEY_CONTEXT,
        },
      ];
      const match = matchGuarded(text, patterns);
      if (match) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `Check deposit scam pattern detected: "${match[0]}"`,
          evidence: extractEvidence(text, match.index, match[0].length),
        };
      }
      return null;
    },
  },

  // ── NEW: Defensive language ────────────────────────────────────────────────
  {
    id: 'defensive_language',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\bthis\s+is\s+(?:not|n['']t)\s+(?:a\s*)?scam\b/i,
        /\bnot\s+a\s+scam\b/i,
        /\b(?:100|one\s+hundred)\s*(?:%\s*)?(?:legit(?:imate)?|real|genuine)\b/i,
        /\btrust\s+(?:me|us)\b/i,
        /\bI\s+(?:promise|assure|guarantee)\s+(?:you\s+)?(?:this\s+is|it'?s?)\s+(?:real|legit|legitimate)\b/i,
        /\bgullible\b/i,
        /\beasy\s+money\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Uses defensive language (a classic scam tell): "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
      }
      return null;
    },
  },

  // ── NEW: Unrealistic bonus tied to short timeframe ────────────────────────
  {
    id: 'unrealistic_bonus',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\bbonus\s+of\s+\$\s*\d[\d,]*\s*(?:USD\s+)?(?:after|upon|within|for)\b[^.]{0,40}\b\d+\s*(?:working\s+)?(?:day|shift|hour)s?\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Unrealistic bonus tied to short timeframe: "${match[0].slice(0, 80)}"`,
            evidence: extractEvidence(text, match.index, Math.min(match[0].length, 80)),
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
      // Only flag truly vague descriptions — skip "our team" etc. which are normal in legit postings
      const vaguePatterns = [
        /\ba\s+leading\s+company\b/i,
        /\bfast[- ]growing\s+company\b/i,
        /\btop\s+company\b/i,
        /\bwell[- ]known\s+(?:company|organization|firm)\b/i,
        /\breputable\s+(?:company|organization|firm)\b/i,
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
      const match = text.match(GENERIC_PROVIDER_EMAIL);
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
        // Not after a conditional: "If you are selected for an interview, we will email you"
        // is how real postings describe their process, not a claim the reader was picked.
        /(?<!\b(?:if|once|when|whether|should|after|until|unless)\s+)\byou\s+(?:have\s+been|'ve\s+been|are)\s+(?:selected|chosen|hired)\b/i,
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
      const hasWorkFromHome =
        /\b(?:remote|work\s+from\s+home|wfh|home-?based|done\s+at\s+home|from\s+home|at\s+home|work\s+remotely|from\s+(?:the\s+)?comfort\s+of\s+(?:your|their)\s+(?:own\s+)?home|work\s+(?:at|in)\s+(?:your|their)\s+(?:own\s+)?home)\b/i.test(text);
      const hasHighPay =
        /\$\s*\d{3}[,\d]*(?:\.\d{1,2})?\s*(?:[-–\/]\s*(?:\$\s*)?\d{3}[,\d]*(?:\.\d{1,2})?\s*)?(?:per\s+|a\s+)?(?:day|daily|week|wk)\b|(?<!\d)\d{3,}\s*\$\s*(?:per\s+|a\s+)?(?:day|daily|week|wk)\b|\bhigh\s+(?:pay|salary|income|earning)\b|\btop\s+(?:pay|salary)\b|\bsix\s+figures?\b|\b(?:earn|make|earning)\s+(?:over\s+|up\s+to\s+)?\$\s*\d{1,3}[,\d]*(?:\.\d{1,2})?\s*(?:[-–]\s*(?:\$\s*)?\d{1,3}[,\d]*(?:\.\d{1,2})?\s*)?(?:per\s+|a\s+)?(?:week|day|daily)\b/i.test(
          text
        );
      const hasNoExperience =
        /\bno\s+(?:\w+\s+)?experience\s*(?:is\s+)?(?:needed|required|necessary)?\b|\bno\s+skills?\s+(?:needed|required)\b/i.test(
          text
        );

      // All 3 present = strongest signal
      if (hasWorkFromHome && hasHighPay && hasNoExperience) {
        return {
          rule: this.id,
          severity: this.severity,
          description:
            'Combines work-from-home, high pay, and no experience needed — a common scam pattern',
          evidence: 'Multiple indicators: work from home + high pay + no experience required',
        };
      }

      // 2 of 3: WFH + high pay (common scam combo even without "no experience" claim)
      if (hasWorkFromHome && hasHighPay) {
        return {
          rule: this.id,
          severity: this.severity,
          description:
            'Combines work-from-home with unusually high pay claims — a common scam lure',
          evidence: 'Indicators: work from home + high pay claims',
        };
      }

      // 2 of 3: WFH + no experience (scam recruiters lure with easy remote work)
      if (hasWorkFromHome && hasNoExperience) {
        return {
          rule: this.id,
          severity: this.severity,
          description:
            'Combines work-from-home with no experience needed — a common scam lure',
          evidence: 'Indicators: work from home + no experience required',
        };
      }

      // 2 of 3: high pay + no experience
      if (hasHighPay && hasNoExperience) {
        return {
          rule: this.id,
          severity: this.severity,
          description:
            'Combines high pay with no experience needed — unrealistic for legitimate employers',
          evidence: 'Indicators: high pay + no experience required',
        };
      }

      return null;
    },
  },

  // ── NEW: MLM / commission scheme ──────────────────────────────────────────
  {
    id: 'mlm_scheme',
    severity: 'medium',
    check(text) {
      // Strong signals — almost always MLM/scam
      const strongPatterns = [
        /\bbe\s+your\s+own\s+boss\b/i,
        /\bfinancial\s+freedom\b/i,
        /\bresidual\s+income\b/i,
        /\bpassive\s+income\b/i,
        /\bgroom\b[^.]{0,40}\bmanagement\b/i,
        /\b(?:six|6)\s+figures?\s+(?:in|within|your\s+first)\b/i,
      ];

      // Weaker signals — common in MLM but also appear in legit sales jobs
      const weakPatterns = [
        /\bunlimited\s+(?:earning|income)\s+potential\b/i,
        /\bbuild\s+(?:your|a|the)\s+(?:own\s+)?(?:team|staff|business)\b/i,
        /\bleads?\s+(?:are\s+)?provided\b/i,
        /\bno\s+cold\s+call/i,
        /\buncapped\s+(?:commission|earning|income)\b/i,
        /\bset\s+your\s+own\s+(?:hours|schedule)\b/i,
      ];

      const strongHits = [];
      for (const p of strongPatterns) {
        const m = text.match(p);
        if (m) strongHits.push(m[0]);
      }
      const weakHits = [];
      for (const p of weakPatterns) {
        const m = text.match(p);
        if (m) weakHits.push(m[0]);
      }

      const allHits = [...strongHits, ...weakHits];

      // Fire if: 1+ strong signal, OR 2+ total signals
      if (strongHits.length >= 1 || allHits.length >= 2) {
        return {
          rule: this.id,
          severity: this.severity,
          description: `MLM/commission scheme language detected: "${allHits.slice(0, 3).join('", "')}"`,
          evidence: allHits.join('; '),
        };
      }

      return null;
    },
  },

  // ── NEW: Money mule / payment forwarding ─────────────────────────────────
  {
    id: 'money_mule',
    severity: 'critical',
    check(text) {
      const patterns = [
        // "receive payments/funds into your [personal] account" + forward/transfer
        /\breceiv(?:e|ing)\s+(?:customer\s+)?(?:payments?|funds?|money|transfers?)\s+(?:into|in|to)\s+(?:your|a)\s+(?:personal\s+)?(?:bank\s+)?account\b/i,
        // "process payments" + "your account" + forward
        /\bprocess(?:ing)?\s+(?:incoming\s+)?(?:payments?|transactions?)\b[^.]{0,100}\b(?:forward|transfer|distribute|send)\s+(?:the\s+)?(?:remaining|rest|funds?|balance|money)\b/i,
        // "deduct your commission" + "forward remaining"
        /\bdeduct(?:ing)?\s+(?:your\s+)?(?:\d+%?\s+)?commission\b[^.]{0,100}\b(?:forward|transfer|send)\b/i,
        // Explicit money forwarding: "forward funds to" / "transfer remaining balance"
        /\bforward(?:ing)?\s+(?:the\s+)?(?:remaining\s+)?(?:balance|funds?|money|amount)\s+(?:to|via)\b/i,
        // "distribute funds to" in payment processing context
        /\bdistribute\s+funds?\s+to\s+(?:appropriate|different|various|designated)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Money mule/payment forwarding pattern detected: "${match[0].slice(0, 80)}"`,
            evidence: extractEvidence(text, match.index, Math.min(match[0].length, 80)),
          };
        }
      }
      return null;
    },
  },

  // ── NEW: Reshipping scam ────────────────────────────────────────────────
  {
    id: 'reshipping_scam',
    severity: 'high',
    check(text) {
      const patterns = [
        // "receive packages at your home" + reship/forward
        /\breceiv(?:e|ing)\s+(?:packages?|shipments?|parcels?)\s+(?:at\s+)?(?:your\s+)?(?:home|address)\b/i,
        // "reship" / "repackage" / "forward packages"
        /\b(?:reship|re-ship|repackage|re-package)\b/i,
        // "forward packages/items to" + distribution/facility
        /\bforward(?:ing)?\s+(?:them|packages?|items?|shipments?)\s+(?:to|via)\s+(?:the\s+)?(?:designated|distribution|next|appropriate)\b/i,
        // "pre-paid shipping labels" provided (for reshipping)
        /\bpre[- ]?paid\s+shipping\s+labels?\b/i,
        // "inspect contents" + "reship/forward"
        /\binspect\s+(?:the\s+)?contents?\b[^.]{0,80}\b(?:reship|forward|send)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Reshipping scam pattern detected: "${match[0].slice(0, 80)}"`,
            evidence: extractEvidence(text, match.index, Math.min(match[0].length, 80)),
          };
        }
      }
      return null;
    },
  },

  // ── NEW: Aggregator / middleman job posting ──────────────────────────────
  {
    id: 'aggregator_middleman',
    severity: 'medium',
    check(text) {
      const patterns = [
        /\b(?:connect(?:ed|ing)?|match(?:ed|ing)?|link(?:ed|ing)?|pair(?:ed|ing)?)\s+(?:you\s+)?with\s+(?:companies|employers|businesses)\s+(?:who\s+are\s+|that\s+are\s+)?(?:hiring|looking|seeking)\b/i,
        /\bcompanies\s+(?:who\s+are\s+|that\s+are\s+)?hiring\s+(?:employees\s+)?(?:directly\s+)?(?:to\s+work|from)\b/i,
        /\bwe\s+(?:are\s+)?seeking\s+individuals\s+to\s+be\s+connected\b/i,
        /\bplace(?:d|ment)?\s+with\s+(?:top|leading|major|various)\s+(?:companies|employers|firms)\b/i,
        /\bwork\s+for\s+(?:top|leading|major|various)\s+(?:companies|brands|employers)\b[^.]{0,60}\b(?:from\s+home|remote)\b/i,
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          return {
            rule: this.id,
            severity: this.severity,
            description: `Appears to be an aggregator/middleman rather than a direct employer: "${match[0]}"`,
            evidence: extractEvidence(text, match.index, match[0].length),
          };
        }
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

      // Check excessive hashtags (common in scam postings)
      const hashtagCount = (text.match(/#\w+/g) || []).length;
      if (hashtagCount > 3) {
        issues.push(`${hashtagCount} hashtags`);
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
      const emailMatch = text.match(EMAIL_WITH_DOMAIN);
      if (!emailMatch) return null;

      const emailDomain = emailMatch[1].toLowerCase();

      // Skip generic email providers — that's handled by generic_email rule
      const genericProviders = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
      if (genericProviders.includes(emailDomain)) return null;

      // A company name is a run of capitalised words. These patterns used to carry the /i flag,
      // which makes [A-Z] match lowercase too, so "Join our team at Acme Corp" read the company
      // as "our team at Acme" and flagged careers@acmecorp.com as a mismatch.
      const NAME = String.raw`([A-Z][\w&'-]*(?:\s+(?:&\s+)?[A-Z][\w&'-]*){0,3})`;
      const companyPatterns = [
        new RegExp(String.raw`\b(?:[Cc]ompany|[Ee]mployer|[Oo]rganization|[Ff]irm)\s*:\s*${NAME}(?=\s*[,.\n])`),
        new RegExp(String.raw`\b(?:[Aa]t|[Ff]or|[Ww]ith|[Jj]oin)\s+${NAME}\s+(?:Inc|INC|LLC|Ltd|LTD|Corp|CORP|Co|Group|Global|International)\b`),
        new RegExp(String.raw`\b${NAME}\s+(?:Inc|INC|LLC|Ltd|LTD|Corp|CORP|Co)\b\.?(?=\s|,|\.|$)`),
      ];

      // Judge the first name found, most specific pattern first. Falling through to a looser
      // pattern after a match let it pick up a different, wrong name and flag that instead.
      const companyMatch = companyPatterns.map((p) => text.match(p)).find(Boolean);
      if (!companyMatch) return null;

      const companyName = companyMatch[1].trim().toLowerCase().replace(/\s+/g, '');
      const emailDomainBase = emailDomain.split('.')[0].toLowerCase();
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

module.exports = { rules, EMAIL_WITH_DOMAIN };

/**
 * Everything the interface says about a verdict, in one place.
 *
 * The scanner matches known scam patterns. Matching nothing is not evidence a posting is real —
 * measured detection is around 13%, and most of what it misses are postings that impersonate
 * real employers and contain no textual anomaly at all. So Skeptik never tells anyone a posting
 * is "Safe". It reports what it did: no known patterns matched.
 *
 * This module exists because that rule was being applied in four separate places and had already
 * broken in two of them — the dashboard filter chip said "Safe", and the analytics pie painted a
 * clean result green and labelled the slice with the raw enum. `verdict.test.js` now asserts the
 * rule directly, so a fifth copy cannot quietly reintroduce it.
 *
 * Keys are lowercase, the form the scanner emits and services/scanner.js normalises to. Analytics
 * rows and filter values stay uppercase because that is the API contract — `getVerdict()` accepts
 * either, so neither side has to know about the other.
 */

// The scanner's own thresholds live on the server (scanner.service.js); the client derives colour
// from the verdict rather than re-deriving it from the score, so the two can never disagree.
export const VERDICTS = {
  safe: {
    label: 'No red flags matched',
    shortLabel: 'No flags',
    flagsHeading: 'No known scam patterns matched — this does not mean the posting is legitimate.',
    // Neutral, not green. A clean result gets no colour of its own anywhere in the product.
    scoreClass: 'text-ink',
    glassClass: '',
    badgeClass: 'bg-[rgba(228,232,237,0.06)] text-ink-2 border border-[rgba(228,232,237,0.08)]',
    chartColor: '#94a0b0', // --color-ink-2
    blindSpotNote:
      'Skeptik cannot detect postings that impersonate real companies. Verify the posting exists on the employer’s own careers site.',
  },
  suspicious: {
    label: 'Elevated Risk',
    shortLabel: 'Elevated Risk',
    flagsHeading: 'Indicators detected',
    scoreClass: 'text-warn',
    glassClass: 'glass-warn',
    badgeClass: 'bg-warn/10 text-warn border border-warn/10',
    chartColor: '#fbbf24', // --color-warn
  },
  likely_scam: {
    label: 'High Risk',
    shortLabel: 'High Risk',
    flagsHeading: 'Multiple indicators detected',
    scoreClass: 'text-danger',
    glassClass: 'glass-danger',
    badgeClass: 'bg-danger/10 text-danger border border-danger/10',
    chartColor: '#f97316', // --color-danger
  },
  scam: {
    label: 'Critical Risk',
    shortLabel: 'Critical Risk',
    flagsHeading: 'Significant amount of indicators detected',
    scoreClass: 'text-scam',
    glassClass: 'glass-scam',
    badgeClass: 'bg-scam/15 text-scam border border-scam/15',
    chartColor: '#ef4444', // --color-scam
  },
  inconclusive: {
    label: 'Inconclusive',
    shortLabel: 'Inconclusive',
    flagsHeading: '',
    scoreClass: 'text-ink-2',
    glassClass: '',
    badgeClass: 'bg-[rgba(228,232,237,0.06)] text-ink-3 border border-[rgba(228,232,237,0.06)]',
    chartColor: '#7c8798', // --color-ink-3
  },
}

export function verdictKey(verdict) {
  return String(verdict || '').toLowerCase()
}

// The `safe` verdict covers every score from 80 to 100, so it can carry a flag or two that were
// not enough to raise the level. Its wording, "No red flags matched", then sat directly above the
// flags it denied. A result with flags gets its own wording; the verdict, the neutral colour and
// the blind-spot note stay the same.
export const SAFE_WITH_FLAGS = {
  ...VERDICTS.safe,
  label: 'Few red flags',
  shortLabel: 'Few flags',
  flagsHeading:
    'Some indicators matched, not enough to raise the risk level. This does not mean the posting is legitimate.',
}

// The single casing-tolerant entry point: 'SAFE' from an analytics row and 'safe' from a
// normalised scan resolve to the same thing, and anything unrecognised degrades to inconclusive
// rather than rendering blank. Pass the flag count wherever flags are shown alongside.
export function getVerdict(verdict, flagCount = 0) {
  const config = VERDICTS[verdictKey(verdict)] || VERDICTS.inconclusive
  return config === VERDICTS.safe && flagCount > 0 ? SAFE_WITH_FLAGS : config
}

// INCONCLUSIVE is deliberately absent: that verdict is never persisted — scanner.controller.js
// returns before writing, because an inconclusive scan analysed nothing worth keeping — so the
// chip could only ever return an empty list.
export const FILTERABLE_VERDICTS = ['safe', 'suspicious', 'likely_scam', 'scam']

// Derived rather than written out, so the uppercase values the API validates stay in lockstep
// with the lowercase keys, and a chip is always labelled the same as the badge it filters to.
// The SAFE chip covers both badges above, so it is named for both.
export const VERDICT_FILTERS = [
  { value: '', label: 'All' },
  ...FILTERABLE_VERDICTS.map((key) => ({
    value: key.toUpperCase(),
    label: key === 'safe' ? 'Few or no flags' : VERDICTS[key].shortLabel,
  })),
]

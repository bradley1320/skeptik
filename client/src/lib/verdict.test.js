import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { VERDICTS, getVerdict, verdictKey, VERDICT_FILTERS } from './verdict'

const ALL = Object.entries(VERDICTS)

describe('verdict lookup', () => {
  it('resolves either casing to the same config', () => {
    expect(getVerdict('SAFE')).toBe(getVerdict('safe'))
    expect(getVerdict('LIKELY_SCAM')).toBe(VERDICTS.likely_scam)
  })

  it.each([null, undefined, '', 'NOT_A_VERDICT'])(
    'degrades %s to inconclusive rather than rendering blank',
    (value) => {
      expect(getVerdict(value)).toBe(VERDICTS.inconclusive)
    }
  )

  it('lowercases via verdictKey', () => {
    expect(verdictKey('SCAM')).toBe('scam')
    expect(verdictKey(null)).toBe('')
  })
})

// The product rule, asserted directly. Detection is around 13%, and most misses are postings
// impersonating real employers with no textual anomaly — so calling anything "Safe" would be
// dishonest to the person deciding whether to apply. This is the test that would have caught the
// dashboard filter chip.
describe('nothing is ever labelled Safe', () => {
  it.each(ALL)('%s has no user-facing "safe" wording', (_key, config) => {
    expect(config.label).not.toMatch(/\bsafe\b/i)
    expect(config.shortLabel).not.toMatch(/\bsafe\b/i)
    expect(config.flagsHeading || '').not.toMatch(/\bis safe\b/i)
  })

  it('has no "Safe" among the filter chips', () => {
    expect(VERDICT_FILTERS.every((f) => !/\bsafe\b/i.test(f.label))).toBe(true)
  })

  it('gives a clean result no colour of its own', () => {
    expect(VERDICTS.safe.scoreClass).toBe('text-ink')
    expect(VERDICTS.safe.glassClass).toBe('')
  })

  it('keeps the blind-spot note attached to the clean result only', () => {
    expect(VERDICTS.safe.blindSpotNote).toMatch(/impersonate real companies/)
    const others = ALL.filter(([key]) => key !== 'safe')
    expect(others.every(([, c]) => !c.blindSpotNote)).toBe(true)
  })
})

describe('filter values match the API contract', () => {
  // The server validates these exact strings; the labels are free to change, the values are not.
  it('sends the uppercase enum and omits INCONCLUSIVE', () => {
    expect(VERDICT_FILTERS.map((f) => f.value)).toEqual([
      '',
      'SAFE',
      'SUSPICIOUS',
      'LIKELY_SCAM',
      'SCAM',
    ])
  })

  it('labels each chip the same as the badge it filters to', () => {
    const chip = VERDICT_FILTERS.find((f) => f.value === 'SCAM')
    expect(chip.label).toBe(VERDICTS.scam.shortLabel)
  })
})

// recharts needs real hex values, so the palette is duplicated out of index.css. Enforced rather
// than trusted: two of these had already drifted from their tokens before this module existed.
describe('chart colours track the design tokens', () => {
  // Read the stylesheet as written, not as Vite serves it: the Tailwind plugin rewrites @theme
  // away, so a `?raw` import returns no tokens, and import.meta.url is an http: URL under jsdom.
  // cwd is the client workspace under `npm test` but the repo root when vitest is invoked from
  // there, so try both rather than depending on how the suite was launched. globalThis.process
  // keeps the browser lint config happy about a Node global.
  const css = ['src/index.css', 'client/src/index.css'].reduce((found, candidate) => {
    if (found) return found
    try {
      return readFileSync(resolve(globalThis.process.cwd(), candidate), 'utf-8')
    } catch {
      return ''
    }
  }, '')
  const token = (name) => {
    const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{3,8})`))
    return match?.[1]
  }

  it.each([
    ['suspicious', 'warn'],
    ['likely_scam', 'danger'],
    ['scam', 'scam'],
    ['inconclusive', 'ink-3'],
  ])('%s uses --color-%s', (verdict, name) => {
    const expected = token(name)
    expect(expected).toBeTruthy()
    expect(VERDICTS[verdict].chartColor).toBe(expected)
  })

  it('paints a clean result neutral rather than green', () => {
    expect(VERDICTS.safe.chartColor).toBe(token('ink-2'))
    expect(VERDICTS.safe.chartColor).not.toBe(token('safe'))
  })
})

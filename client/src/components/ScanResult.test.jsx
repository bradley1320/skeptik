import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import ScanResult from './ScanResult'

describe('ScanResult', () => {
  it('returns null when no result provided', () => {
    const { container } = render(<ScanResult result={null} />)
    expect(container.innerHTML).toBe('')
  })

  it('renders score and verdict for a safe result', () => {
    const result = {
      trustScore: 85,
      verdict: 'safe',
      flags: [],
      metadata: { analyzedAt: '2025-01-15T12:00:00Z', rulesChecked: 17, flagsFound: 0 },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText('85')).toBeInTheDocument()
    expect(screen.getByText('No red flags matched')).toBeInTheDocument()
    expect(screen.getByText(/does not mean the posting is legitimate/)).toBeInTheDocument()
    // The rule at the render level, not just in the config: nothing tells the user "Safe".
    expect(screen.queryByText('Safe')).not.toBeInTheDocument()
  })

  it('warns about the impersonation blind spot on a clean result', () => {
    const result = {
      trustScore: 100,
      verdict: 'safe',
      flags: [],
      metadata: { analyzedAt: '2025-01-15T12:00:00Z', rulesChecked: 17, flagsFound: 0 },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText(/cannot detect postings that impersonate real companies/)).toBeInTheDocument()
  })

  it('does not show the impersonation note when flags were found', () => {
    const result = {
      trustScore: 40,
      verdict: 'likely_scam',
      flags: [{ rule: 'upfront_fee', severity: 'high', description: 'Requires upfront payment' }],
      metadata: { analyzedAt: '2025-01-15T12:00:00Z', flagsFound: 1 },
    }
    render(<ScanResult result={result} />)
    expect(screen.queryByText(/cannot detect postings that impersonate/)).not.toBeInTheDocument()
  })

  // Stored scans come back as the uppercase Prisma enum. Every history row and every shared
  // link rendered as a grey "Inconclusive" until this was normalized.
  it.each([
    ['SCAM', 'Critical Risk'],
    ['SAFE', 'No red flags matched'],
    ['LIKELY_SCAM', 'High Risk'],
    ['SUSPICIOUS', 'Elevated Risk'],
  ])('renders the uppercase stored verdict %s as %s', (stored, label) => {
    const result = {
      trustScore: 20,
      verdict: stored,
      flags: [],
      metadata: { analyzedAt: '2025-01-15T12:00:00Z', flagsFound: 0 },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText(label)).toBeInTheDocument()
    expect(screen.queryByText('Inconclusive')).not.toBeInTheDocument()
  })

  it('renders score and verdict for a scam result with flags', () => {
    const result = {
      trustScore: 15,
      verdict: 'scam',
      flags: [
        { rule: 'upfront_fee', severity: 'critical', description: 'Requires upfront payment', evidence: 'Send $200 to start' },
        { rule: 'vague_description', severity: 'medium', description: 'Vague job description' },
      ],
      metadata: { analyzedAt: '2025-01-15T12:00:00Z', rulesChecked: 17, flagsFound: 2 },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText('15')).toBeInTheDocument()
    expect(screen.getByText('Critical Risk')).toBeInTheDocument()
    expect(screen.getByText('Significant amount of indicators detected')).toBeInTheDocument()
    expect(screen.getByText('Requires upfront payment')).toBeInTheDocument()
    expect(screen.getByText('Vague job description')).toBeInTheDocument()
    expect(screen.getByText(/Send \$200 to start/)).toBeInTheDocument()
  })

  it('renders inconclusive state without score', () => {
    const result = {
      trustScore: 0,
      verdict: 'inconclusive',
      flags: [],
      metadata: { reason: 'Only 1 word received.' },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText('Nothing to analyze yet')).toBeInTheDocument()
    expect(screen.getByText('Only 1 word received.')).toBeInTheDocument()
    expect(screen.getByText(/didn.t count against your daily scans/)).toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('still renders the legacy metadata.error message', () => {
    const result = {
      trustScore: 0,
      verdict: 'inconclusive',
      flags: [],
      metadata: { error: 'Could not parse content' },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText('Could not parse content')).toBeInTheDocument()
  })

  it('renders disclaimer text', () => {
    const result = {
      trustScore: 50,
      verdict: 'suspicious',
      flags: [],
      metadata: { analyzedAt: '2025-01-15T12:00:00Z' },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText(/reports signals, not verdicts/)).toBeInTheDocument()
  })
})

// Scores 80-95 are the same verdict as a clean 100, with a flag or two that did not raise the
// level. The headline used to read "No red flags matched" directly above those flags.
describe('ScanResult with flags under a clean verdict', () => {
  it('does not deny the flags it is showing', () => {
    const result = {
      trustScore: 80,
      verdict: 'safe',
      flags: [{ rule: 'unrealistic_salary', severity: 'high', description: 'Unrealistic salary claim detected', evidence: '$500 per day' }],
      metadata: { analyzedAt: '2025-01-15T12:00:00Z', rulesChecked: 22, flagsFound: 1 },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText('Unrealistic salary claim detected')).toBeInTheDocument()
    expect(screen.queryByText('No red flags matched')).not.toBeInTheDocument()
    expect(screen.queryByText(/No known scam patterns matched/)).not.toBeInTheDocument()
    expect(screen.getByText('Few red flags')).toBeInTheDocument()
  })
})

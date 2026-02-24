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
    expect(screen.getByText('Low Risk')).toBeInTheDocument()
    expect(screen.getByText('No indicators found')).toBeInTheDocument()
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
      metadata: { error: 'Could not parse content' },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText('Analysis Inconclusive')).toBeInTheDocument()
    expect(screen.getByText('Could not parse content')).toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('renders disclaimer text', () => {
    const result = {
      trustScore: 50,
      verdict: 'suspicious',
      flags: [],
      metadata: { analyzedAt: '2025-01-15T12:00:00Z' },
    }
    render(<ScanResult result={result} />)
    expect(screen.getByText(/not a substitute for personal judgment/)).toBeInTheDocument()
  })
})

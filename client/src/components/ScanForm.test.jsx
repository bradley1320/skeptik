import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import ScanForm from './ScanForm'

vi.mock('../services/auth', () => ({
  resendVerification: vi.fn(() => Promise.resolve()),
}))

describe('ScanForm', () => {
  beforeEach(() => {
    // The scan form now persists its draft; without this, text typed in one test
    // rehydrates into the next.
    try { sessionStorage.clear() } catch { /* jsdom always has it */ }
  })

  const defaultProps = {
    onScan: vi.fn(),
    isLoading: false,
    usage: null,
    user: { id: 'u1', email: 'a@b.com', emailVerified: true },
  }

  it('renders text area and submit button', () => {
    render(<ScanForm {...defaultProps} />)
    expect(screen.getByPlaceholderText(/Paste the full text/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Analyze Posting' })).toBeInTheDocument()
  })

  it('disables submit button when text is empty', () => {
    render(<ScanForm {...defaultProps} />)
    expect(screen.getByRole('button', { name: 'Analyze Posting' })).toBeDisabled()
  })

  // 40+ words, matching the scanner's minimum-content gate.
  const validPosting =
    'Customer Support Specialist at Northwind Systems. This is a full time remote position ' +
    'based in Austin, TX. You will answer inbound tickets, escalate technical issues to the ' +
    'engineering team, and maintain our internal documentation. Requirements include two years ' +
    'of support experience and strong written communication skills. Salary is 55,000 dollars.'

  it('calls onScan with text on valid submission', () => {
    const onScan = vi.fn()
    render(<ScanForm {...defaultProps} onScan={onScan} />)
    fireEvent.change(screen.getByPlaceholderText(/Paste the full text/), {
      target: { value: validPosting },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Posting' }))
    expect(onScan).toHaveBeenCalledWith({ text: validPosting })
  })

  it('refuses to spend a scan on input too short to analyze', () => {
    const onScan = vi.fn()
    render(<ScanForm {...defaultProps} onScan={onScan} />)
    fireEvent.change(screen.getByPlaceholderText(/Paste the full text/), {
      target: { value: 'hello' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Posting' }))
    expect(onScan).not.toHaveBeenCalled()
    expect(screen.getByText(/only 1 word/i)).toBeInTheDocument()
  })

  it('shows loading state when isLoading is true', () => {
    render(<ScanForm {...defaultProps} isLoading={true} />)
    expect(screen.getByText('Scanning...')).toBeInTheDocument()
  })

  it('shows usage indicator when usage data provided', () => {
    render(<ScanForm {...defaultProps} usage={{ used: 5, limit: 25 }} />)
    expect(screen.getByText('5/25 today')).toBeInTheDocument()
  })

  it('shows email verification required message when user is not verified', () => {
    render(
      <ScanForm
        {...defaultProps}
        user={{ id: 'u1', email: 'a@b.com', emailVerified: false }}
      />
    )
    expect(screen.getByText('Email verification required')).toBeInTheDocument()
    expect(screen.getByText(/Check your email to verify/)).toBeInTheDocument()
    expect(screen.getByText('Resend verification email')).toBeInTheDocument()
    // Scan form should not be visible
    expect(screen.queryByPlaceholderText(/Paste a job posting/)).not.toBeInTheDocument()
  })
  // The submit handler could never run while the button was disabled, so the over-limit message
  // it set was unreachable and the user just got a dead button with no explanation.
  it('explains an over-length paste without needing a submit', () => {
    render(<ScanForm {...defaultProps} />)
    const textarea = screen.getByPlaceholderText(/Paste a job posting|Paste the full text/)
    fireEvent.change(textarea, { target: { value: 'x'.repeat(15001) } })

    expect(screen.getByText(/1 over the 15,000 limit/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /analyze/i })).toBeDisabled()
  })

  it('shows the limit as a denominator rather than a bare count', () => {
    render(<ScanForm {...defaultProps} />)
    expect(screen.getByText(/0 \/ 15,000 chars/)).toBeInTheDocument()
  })

  it('states the word minimum before it can be failed', () => {
    render(<ScanForm {...defaultProps} />)
    expect(screen.getByText(/40 words minimum/)).toBeInTheDocument()
  })

  it('says so when the daily count could not be fetched, rather than hiding the meter', () => {
    render(<ScanForm {...defaultProps} usageUnavailable />)
    expect(screen.getByText(/Daily scan count unavailable/)).toBeInTheDocument()
  })

  it('restores an unsent posting that was left in session storage', () => {
    sessionStorage.setItem('skeptik.draft', 'a posting I pasted earlier')
    render(<ScanForm {...defaultProps} />)
    expect(screen.getByDisplayValue('a posting I pasted earlier')).toBeInTheDocument()
  })
})
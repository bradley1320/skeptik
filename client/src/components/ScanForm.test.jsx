import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import ScanForm from './ScanForm'

vi.mock('../services/auth', () => ({
  resendVerification: vi.fn(() => Promise.resolve()),
}))

describe('ScanForm', () => {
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
})

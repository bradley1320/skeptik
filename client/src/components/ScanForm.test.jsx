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

  it('calls onScan with text on valid submission', () => {
    const onScan = vi.fn()
    render(<ScanForm {...defaultProps} onScan={onScan} />)
    fireEvent.change(screen.getByPlaceholderText(/Paste the full text/), {
      target: { value: 'This is a job posting to check' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Posting' }))
    expect(onScan).toHaveBeenCalledWith({ text: 'This is a job posting to check' })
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

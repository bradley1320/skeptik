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

  it('renders text mode by default', () => {
    render(<ScanForm {...defaultProps} />)
    expect(screen.getByPlaceholderText(/Paste a job posting/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Analyze Posting' })).toBeInTheDocument()
  })

  it('disables submit button when text is empty', () => {
    render(<ScanForm {...defaultProps} />)
    expect(screen.getByRole('button', { name: 'Analyze Posting' })).toBeDisabled()
  })

  it('calls onScan with text on valid submission', () => {
    const onScan = vi.fn()
    render(<ScanForm {...defaultProps} onScan={onScan} />)
    fireEvent.change(screen.getByPlaceholderText(/Paste a job posting/), {
      target: { value: 'This is a job posting to check' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Posting' }))
    expect(onScan).toHaveBeenCalledWith({ text: 'This is a job posting to check' })
  })

  it('shows loading state when isLoading is true', () => {
    render(<ScanForm {...defaultProps} isLoading={true} />)
    expect(screen.getByText('Analyzing...')).toBeInTheDocument()
  })

  it('allows URL mode for all users', () => {
    render(<ScanForm {...defaultProps} />)
    const urlButton = screen.getByRole('button', { name: /Scan URL/i })
    expect(urlButton).not.toBeDisabled()
    fireEvent.click(urlButton)
    expect(screen.getByPlaceholderText(/https:\/\/example.com/)).toBeInTheDocument()
  })

  it('validates URL format in URL mode', () => {
    const onScan = vi.fn()
    const { container } = render(<ScanForm {...defaultProps} onScan={onScan} />)
    fireEvent.click(screen.getByRole('button', { name: /Scan URL/i }))
    fireEvent.change(screen.getByPlaceholderText(/https:\/\/example.com/), {
      target: { value: 'not-a-url' },
    })
    fireEvent.submit(container.querySelector('form'))
    expect(screen.getByText(/valid URL starting with http/)).toBeInTheDocument()
    expect(onScan).not.toHaveBeenCalled()
  })

  it('shows usage indicator when usage data provided', () => {
    render(<ScanForm {...defaultProps} usage={{ textUsed: 3, textLimit: 10, urlUsed: 1, urlLimit: 3 }} />)
    expect(screen.getByText('3/10 text')).toBeInTheDocument()
    expect(screen.getByText('1/3 URL')).toBeInTheDocument()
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

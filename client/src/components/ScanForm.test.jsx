import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import ScanForm from './ScanForm'

describe('ScanForm', () => {
  const defaultProps = {
    onScan: vi.fn(),
    isLoading: false,
    isPro: false,
    usage: null,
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

  it('disables URL tab for non-pro users', () => {
    render(<ScanForm {...defaultProps} isPro={false} />)
    const urlButton = screen.getByRole('button', { name: /Scan URL/i })
    expect(urlButton).toBeDisabled()
  })

  it('allows URL mode for pro users', () => {
    render(<ScanForm {...defaultProps} isPro={true} />)
    fireEvent.click(screen.getByRole('button', { name: /Scan URL/i }))
    expect(screen.getByPlaceholderText(/https:\/\/example.com/)).toBeInTheDocument()
  })

  it('validates URL format in URL mode', () => {
    const onScan = vi.fn()
    const { container } = render(<ScanForm {...defaultProps} onScan={onScan} isPro={true} />)
    fireEvent.click(screen.getByRole('button', { name: /Scan URL/i }))
    fireEvent.change(screen.getByPlaceholderText(/https:\/\/example.com/), {
      target: { value: 'not-a-url' },
    })
    fireEvent.submit(container.querySelector('form'))
    expect(screen.getByText(/valid URL starting with http/)).toBeInTheDocument()
    expect(onScan).not.toHaveBeenCalled()
  })

  it('shows usage indicator when usage data provided', () => {
    render(<ScanForm {...defaultProps} usage={{ used: 3, limit: 5 }} />)
    expect(screen.getByText('3/5 scans this month')).toBeInTheDocument()
  })
})

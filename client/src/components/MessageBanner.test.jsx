import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import MessageBanner from './MessageBanner'

describe('MessageBanner', () => {
  it('renders nothing without a message', () => {
    const { container } = render(<MessageBanner message={null} />)
    expect(container.innerHTML).toBe('')
  })

  it('renders a title above the text when one is given', () => {
    render(<MessageBanner message={{ type: 'warn', title: 'You were signed out', text: 'Log back in.' }} />)
    expect(screen.getByText('You were signed out')).toBeInTheDocument()
    expect(screen.getByText('Log back in.')).toBeInTheDocument()
  })

  it('announces errors as alerts and everything else as status', () => {
    const { rerender } = render(<MessageBanner message={{ type: 'error', text: 'Broke' }} />)
    expect(screen.getByRole('alert')).toBeInTheDocument()

    rerender(<MessageBanner message={{ type: 'success', text: 'Done' }} />)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('shows a retry only when one is offered', () => {
    const onRetry = vi.fn()
    const { rerender } = render(<MessageBanner message={{ type: 'error', text: 'Broke' }} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()

    rerender(<MessageBanner message={{ type: 'error', text: 'Broke' }} onRetry={onRetry} retryLabel="Retry export" />)
    fireEvent.click(screen.getByRole('button', { name: 'Retry export' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  // The four Settings call sites pass { type: 'success' | 'error' } and must keep working.
  it('still renders the two tones Settings uses, and falls back for anything else', () => {
    const { rerender, container } = render(<MessageBanner message={{ type: 'success', text: 'Saved' }} />)
    expect(container.firstChild.className).toMatch(/text-safe/)

    rerender(<MessageBanner message={{ type: 'nonsense', text: 'Hmm' }} />)
    expect(container.firstChild.className).toMatch(/text-scam/)
  })
})

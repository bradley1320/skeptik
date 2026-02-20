import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Landing from './Landing'

// Mock hooks and services so Landing renders without real API calls
vi.mock('../hooks/useScan', () => ({
  useScan: () => ({
    result: null,
    isLoading: false,
    error: null,
    submitScan: vi.fn(),
    resetScan: vi.fn(),
  }),
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: null }),
}))

vi.mock('../services/users', () => ({
  getUsage: vi.fn(() => Promise.resolve({ textUsed: 0, textLimit: 10, urlUsed: 0, urlLimit: 3, used: 0, limit: 13, tier: 'FREE' })),
}))

function renderLanding() {
  return render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>
  )
}

describe('Landing', () => {
  it('renders hero section', () => {
    renderLanding()
    expect(screen.getByText(/Is That Job Posting a/)).toBeInTheDocument()
    expect(screen.getByText('Scam?')).toBeInTheDocument()
    expect(screen.getByText('Check a Job Posting')).toBeInTheDocument()
  })

  it('renders stats section', () => {
    renderLanding()
    expect(screen.getByText('28')).toBeInTheDocument()
    expect(screen.getByText('94%')).toBeInTheDocument()
    expect(screen.getByText('<2s')).toBeInTheDocument()
  })

  it('renders How It Works section', () => {
    renderLanding()
    expect(screen.getByText('How It Works')).toBeInTheDocument()
    expect(screen.getByText('Paste')).toBeInTheDocument()
    expect(screen.getByText('Analyze')).toBeInTheDocument()
    expect(screen.getByText('Results')).toBeInTheDocument()
  })

  it('renders FAQ section with toggleable items', () => {
    renderLanding()
    expect(screen.getByText('Frequently Asked Questions')).toBeInTheDocument()

    const faqQuestion = screen.getByText('How does Skeptik detect job scams?')
    expect(faqQuestion).toBeInTheDocument()

    // Answer should not be visible initially
    expect(screen.queryByText(/analyzes 28 scam indicators/)).not.toBeInTheDocument()

    // Click to open
    fireEvent.click(faqQuestion)
    expect(screen.getByText(/analyzes 28 scam indicators/)).toBeInTheDocument()

    // Click to close
    fireEvent.click(faqQuestion)
    expect(screen.queryByText(/analyzes 28 scam indicators/)).not.toBeInTheDocument()
  })

  it('renders footer with links', () => {
    renderLanding()
    expect(screen.getByText('Privacy Policy')).toBeInTheDocument()
    expect(screen.getByText('Terms of Service')).toBeInTheDocument()
  })

  it('shows Create Account link when not logged in', () => {
    renderLanding()
    expect(screen.getByText('Create Account')).toBeInTheDocument()
  })
})

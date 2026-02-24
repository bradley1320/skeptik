import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Landing from './Landing'

vi.mock('../hooks/useScan', () => ({
  useScan: () => ({
    result: null,
    isLoading: false,
    error: null,
    submitScan: vi.fn(),
    resetScan: vi.fn(),
  }),
}))

const mockUseAuth = vi.fn(() => ({ user: null }))
vi.mock('../hooks/useAuth', () => ({
  useAuth: (...args) => mockUseAuth(...args),
}))

vi.mock('../services/users', () => ({
  getUsage: vi.fn(() => Promise.resolve({ textUsed: 0, textLimit: 10, urlUsed: 0, urlLimit: 3, used: 0, limit: 13, tier: 'FREE' })),
}))

vi.mock('../services/auth', () => ({
  resendVerification: vi.fn(() => Promise.resolve()),
}))

function renderLanding() {
  return render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>
  )
}

describe('Landing', () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({ user: null })
  })

  it('renders tagline', () => {
    renderLanding()
    expect(screen.getByText(/Paste a job posting/)).toBeInTheDocument()
  })

  it('renders footer with links', () => {
    renderLanding()
    expect(screen.getByText('Privacy')).toBeInTheDocument()
    expect(screen.getByText('Terms')).toBeInTheDocument()
  })

  it('shows sign-in prompt when not logged in', () => {
    renderLanding()
    expect(screen.getByText('Sign in to start scanning')).toBeInTheDocument()
    expect(screen.getByText('Sign Up')).toBeInTheDocument()
    expect(screen.getByText('Log in')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText(/Paste the full text/)).not.toBeInTheDocument()
  })

  it('shows scan form when logged in', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'u1', email: 'a@b.com', emailVerified: true } })
    renderLanding()
    expect(screen.queryByText('Sign in to start scanning')).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Paste the full text/)).toBeInTheDocument()
  })

  it('shows subtext with pricing link', () => {
    renderLanding()
    expect(screen.getByText(/Free tier/)).toBeInTheDocument()
    expect(screen.getByText('Pricing')).toBeInTheDocument()
  })
})

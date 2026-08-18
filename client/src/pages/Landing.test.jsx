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
    retryScan: vi.fn(),
    resetScan: vi.fn(),
  }),
}))

const mockUseAuth = vi.fn(() => ({ user: null }))
vi.mock('../hooks/useAuth', () => ({
  useAuth: (...args) => mockUseAuth(...args),
}))

vi.mock('../services/users', () => ({
  getUsage: vi.fn(() => Promise.resolve({ used: 0, limit: 25 })),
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
    // The scan form now persists its draft; without this, text typed in one test
    // rehydrates into the next.
    try { sessionStorage.clear() } catch { /* jsdom always has it */ }
    mockUseAuth.mockReturnValue({ user: null })
  })

  it('renders tagline', () => {
    renderLanding()
    expect(screen.getByText(/Paste a job posting/)).toBeInTheDocument()
  })

  // The footer moved to Layout so it renders on every route — covered in Layout.test.jsx.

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

  it('shows subtext about free scans', () => {
    renderLanding()
    expect(screen.getByText(/25 scans\/day/)).toBeInTheDocument()
  })
})

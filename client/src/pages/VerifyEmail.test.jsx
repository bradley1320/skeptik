import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import VerifyEmail from './VerifyEmail'
import { verifyEmail, resendVerification, resendVerificationPublic } from '../services/auth'

const mockUseAuth = vi.fn(() => ({ user: null, setUser: vi.fn() }))
vi.mock('../hooks/useAuth', () => ({
  useAuth: (...args) => mockUseAuth(...args),
}))

vi.mock('../services/auth', () => ({
  verifyEmail: vi.fn(),
  resendVerification: vi.fn(() => Promise.resolve({})),
  resendVerificationPublic: vi.fn(() => Promise.resolve({ message: 'A new link is on its way.' })),
}))

function renderVerify() {
  return render(
    <MemoryRouter initialEntries={['/verify-email?token=abc']}>
      <Routes>
        <Route path="/verify-email" element={<VerifyEmail />} />
      </Routes>
    </MemoryRouter>
  )
}

const signedIn = () => mockUseAuth.mockReturnValue({ user: { id: 'u1' }, setUser: vi.fn() })
const signedOut = () => mockUseAuth.mockReturnValue({ user: null, setUser: vi.fn() })

describe('VerifyEmail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    signedOut()
  })

  describe('after a successful verification', () => {
    // Most people open this from their mail client with no session in this browser. Sending them
    // to a protected route just bounced them to /login with no explanation.
    it('sends a signed-out visitor to log in, not to the dashboard', async () => {
      verifyEmail.mockResolvedValue({ message: 'Email verified successfully' })
      renderVerify()

      await waitFor(() => expect(screen.getByText('Email verified')).toBeInTheDocument())
      expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute('href', '/login')
      expect(screen.queryByRole('link', { name: /dashboard/i })).not.toBeInTheDocument()
    })

    it('sends a signed-in visitor to the dashboard', async () => {
      signedIn()
      verifyEmail.mockResolvedValue({ message: 'Email verified successfully' })
      renderVerify()

      await waitFor(() => expect(screen.getByText('Email verified')).toBeInTheDocument())
      expect(screen.getByRole('link', { name: /dashboard/i })).toHaveAttribute('href', '/dashboard')
    })
  })

  describe('after a failed verification', () => {
    beforeEach(() => {
      verifyEmail.mockRejectedValue(new Error('Invalid or expired verification token'))
    })

    // The old closed loop: an unverified account cannot log in, so "Log in to Resend" pointed at
    // a resend the user could never reach.
    it('offers a signed-out visitor a direct resend instead of telling them to log in', async () => {
      renderVerify()

      await waitFor(() => expect(screen.getByText('Verification failed')).toBeInTheDocument())
      expect(screen.queryByText(/log in to resend/i)).not.toBeInTheDocument()

      fireEvent.change(screen.getByLabelText(/send a new link to/i), {
        target: { value: 'a@b.com' },
      })
      fireEvent.click(screen.getByRole('button', { name: /send a new link/i }))

      await waitFor(() =>
        expect(screen.getByText('A new link is on its way.')).toBeInTheDocument()
      )
      expect(resendVerificationPublic).toHaveBeenCalledWith('a@b.com')
    })

    it('uses the authenticated resend when there is a session', async () => {
      signedIn()
      renderVerify()

      await waitFor(() => expect(screen.getByText('Verification failed')).toBeInTheDocument())
      fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }))

      await waitFor(() => expect(resendVerification).toHaveBeenCalled())
      expect(resendVerificationPublic).not.toHaveBeenCalled()
    })

    // The server clears the token on use, so link prefetchers can consume it before the human
    // clicks. That user is verified — the screen must not imply their account is broken.
    it('tells someone who may already be verified that they can just log in', async () => {
      renderVerify()

      await waitFor(() => expect(screen.getByText('Verification failed')).toBeInTheDocument())
      expect(screen.getByText(/already verified this address/i)).toBeInTheDocument()
    })
  })
})

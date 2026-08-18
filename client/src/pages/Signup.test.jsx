import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Signup from './Signup'
import { resendVerificationPublic } from '../services/auth'

const mockRegister = vi.fn()
const mockUseAuth = vi.fn(() => ({
  register: mockRegister,
  googleLogin: vi.fn(),
  user: null,
  isLoading: false,
}))
vi.mock('../hooks/useAuth', () => ({
  useAuth: (...args) => mockUseAuth(...args),
}))

vi.mock('../services/auth', () => ({
  resendVerificationPublic: vi.fn(() => Promise.resolve({ message: 'A new link is on its way.' })),
}))

function renderSignup() {
  return render(
    <MemoryRouter>
      <Signup />
    </MemoryRouter>
  )
}

function fillForm(password, confirm = password) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: confirm } })
}

async function registerSuccessfully() {
  mockRegister.mockResolvedValue({ email: 'a@b.com' })
  renderSignup()
  fillForm('Password1!')
  fireEvent.click(screen.getByRole('button', { name: /create account/i }))
  await waitFor(() => expect(screen.getByText('Verify your email')).toBeInTheDocument())
}

describe('Signup', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseAuth.mockReturnValue({
      register: mockRegister,
      googleLogin: vi.fn(),
      user: null,
      isLoading: false,
    })
  })

  it('states every password requirement before anything is typed', () => {
    renderSignup()
    expect(screen.getByText('At least 8 characters')).toBeInTheDocument()
    expect(screen.getByText('One uppercase letter')).toBeInTheDocument()
    expect(screen.getByText('One lowercase letter')).toBeInTheDocument()
    expect(screen.getByText('One number')).toBeInTheDocument()
    expect(screen.getByText('One special character')).toBeInTheDocument()
  })

  // The regression test for the compounding bug: every rejected request used to spend an auth
  // rate-limit attempt the user would later need in order to log in.
  it('sends no request for a password the server would reject', async () => {
    renderSignup()
    fillForm('password')
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() =>
      expect(screen.getByText(/does not meet all the requirements/i)).toBeInTheDocument()
    )
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('registers once when the password satisfies all five rules', async () => {
    await registerSuccessfully()
    expect(mockRegister).toHaveBeenCalledTimes(1)
    expect(mockRegister).toHaveBeenCalledWith('a@b.com', 'Password1!')
  })

  it('still rejects mismatched confirmation', async () => {
    renderSignup()
    fillForm('Password1!', 'Password2!')
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => expect(screen.getByText(/do not match/i)).toBeInTheDocument())
    expect(mockRegister).not.toHaveBeenCalled()
  })

  describe('confirmation screen', () => {
    it('names the sender and the spam folder', async () => {
      await registerSuccessfully()
      expect(screen.getByText(/noreply@skeptik\.app/)).toBeInTheDocument()
      expect(screen.getByText(/spam or junk/i)).toBeInTheDocument()
    })

    // Previously a dead end: if the email never arrived there was nothing to do here.
    it('can resend the verification email and reports the outcome', async () => {
      await registerSuccessfully()

      fireEvent.click(screen.getByRole('button', { name: /send it again/i }))

      await waitFor(() =>
        expect(screen.getByText('A new link is on its way.')).toBeInTheDocument()
      )
      expect(resendVerificationPublic).toHaveBeenCalledWith('a@b.com')
    })

    it('reports a failed resend rather than failing silently', async () => {
      resendVerificationPublic.mockRejectedValueOnce(new Error('boom'))
      await registerSuccessfully()

      fireEvent.click(screen.getByRole('button', { name: /send it again/i }))

      await waitFor(() =>
        expect(screen.getByText(/could not send right now/i)).toBeInTheDocument()
      )
    })
  })
})

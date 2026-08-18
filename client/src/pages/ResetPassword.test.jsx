import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import ResetPassword from './ResetPassword'
import { resetPassword } from '../services/auth'

vi.mock('../services/auth', () => ({
  resetPassword: vi.fn(() => Promise.resolve({})),
}))

function renderReset() {
  return render(
    <MemoryRouter initialEntries={['/reset-password?token=abc']}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
      </Routes>
    </MemoryRouter>
  )
}

function fill(password, confirm = password) {
  fireEvent.change(screen.getByLabelText('New Password'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('Confirm Password'), { target: { value: confirm } })
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: /reset password/i }))

describe('ResetPassword', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('states every password requirement', () => {
    renderReset()
    expect(screen.getByText('One uppercase letter')).toBeInTheDocument()
    expect(screen.getByText('One lowercase letter')).toBeInTheDocument()
  })

  // This page checked length, number and special but neither case, so these two passed here and
  // were then rejected by the server — on a page reachable only from a one-hour token.
  it.each(['password1!', 'PASSWORD1!'])('sends no request for %s', async (password) => {
    renderReset()
    fill(password)
    submit()

    await waitFor(() =>
      expect(screen.getByText(/does not meet all the requirements/i)).toBeInTheDocument()
    )
    expect(resetPassword).not.toHaveBeenCalled()
  })

  it('submits a password that satisfies all five rules', async () => {
    renderReset()
    fill('Password1!')
    submit()

    await waitFor(() => expect(resetPassword).toHaveBeenCalledWith('abc', 'Password1!'))
  })

  it('still rejects mismatched confirmation', async () => {
    renderReset()
    fill('Password1!', 'Password2!')
    submit()

    await waitFor(() => expect(screen.getByText(/do not match/i)).toBeInTheDocument())
    expect(resetPassword).not.toHaveBeenCalled()
  })
})

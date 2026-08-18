import { render, screen, waitFor, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useContext, useEffect } from 'react'
import { AuthProvider, AuthContext } from './AuthContext'
import * as authService from '../services/auth'
import { SESSION_ACTIVE, SESSION_NONE } from '../utils/session'

vi.mock('../services/api', () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: { id: 'u1', email: 'a@b.com' } })) },
  setAccessToken: vi.fn(),
  onTokenRefreshed: vi.fn(),
  onAuthFailure: vi.fn(),
}))

vi.mock('../services/auth', () => ({
  refreshToken: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  googleLogin: vi.fn(),
  logout: vi.fn(() => Promise.resolve()),
}))

// Deliberately NOT mocking ../utils/session — these tests assert against real storage, because
// the bug being guarded against is a mistake in how the hint is written and read.

// Captured in an effect rather than during render, so the tests can drive login/logout without
// reassigning a module variable mid-render.
let ctx
function Probe() {
  const value = useContext(AuthContext)
  useEffect(() => { ctx = value })
  return <div>{value.isLoading ? 'loading' : 'ready'}</div>
}

function renderProvider() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  )
}

describe('AuthProvider bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    ctx = null
  })

  // The deploy-safety assertion. An absent hint means "we don't know", and we must still try —
  // otherwise the first load after this ships logs out everyone who is currently signed in.
  // If someone collapses the hint to a boolean, this is the test that fails.
  it('attempts a refresh when no hint has been stored yet', async () => {
    const err = new Error('No session')
    err.status = 401
    err.errorCode = 'NO_SESSION'
    authService.refreshToken.mockRejectedValue(err)

    renderProvider()

    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())
    expect(authService.refreshToken).toHaveBeenCalledTimes(1)
  })

  it('attempts a refresh when the hint says a session was active', async () => {
    window.localStorage.setItem('skeptik.session', SESSION_ACTIVE)
    authService.refreshToken.mockResolvedValue({ accessToken: 'tok' })

    renderProvider()

    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())
    expect(authService.refreshToken).toHaveBeenCalledTimes(1)
  })

  // The fix for the original bug: a visitor who has never signed in stops spending an auth
  // rate-limit attempt on every page load.
  it('skips the refresh entirely when the hint says there is no session', async () => {
    window.localStorage.setItem('skeptik.session', SESSION_NONE)

    renderProvider()

    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())
    expect(authService.refreshToken).not.toHaveBeenCalled()
  })

  it('records none when the server says there was no cookie, so the next load skips it', async () => {
    const err = new Error('No session')
    err.status = 401
    err.errorCode = 'NO_SESSION'
    authService.refreshToken.mockRejectedValue(err)

    renderProvider()

    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())
    expect(window.localStorage.getItem('skeptik.session')).toBe(SESSION_NONE)
  })

  // A refresh can fail without proving anything about the session — rate limited, server down,
  // connection dropped. Recording 'none' there would skip the refresh on every later load and
  // sign out a user who is still signed in, turning a transient failure into a sticky one.
  it.each([
    ['a rate limit', 429],
    ['a server error', 503],
    ['a dropped connection', undefined],
  ])('does not record none after %s', async (_label, status) => {
    window.localStorage.setItem('skeptik.session', SESSION_ACTIVE)
    const err = new Error('could not tell')
    err.status = status
    authService.refreshToken.mockRejectedValue(err)

    renderProvider()

    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())
    expect(window.localStorage.getItem('skeptik.session')).toBe(SESSION_ACTIVE)
  })

  it('records active after a successful login', async () => {
    authService.refreshToken.mockRejectedValue(
      Object.assign(new Error('No session'), { status: 401, errorCode: 'NO_SESSION' })
    )
    authService.login.mockResolvedValue({ user: { id: 'u1' }, accessToken: 'tok' })

    renderProvider()
    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())

    await act(async () => { await ctx.login('a@b.com', 'pw') })

    expect(window.localStorage.getItem('skeptik.session')).toBe(SESSION_ACTIVE)
  })

  it('records none after logout', async () => {
    window.localStorage.setItem('skeptik.session', SESSION_ACTIVE)
    authService.refreshToken.mockResolvedValue({ accessToken: 'tok' })

    renderProvider()
    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())

    await act(async () => { await ctx.logout() })

    expect(window.localStorage.getItem('skeptik.session')).toBe(SESSION_NONE)
  })

  it('does not record a session for a registration, which issues no token', async () => {
    const err = new Error('No session')
    err.status = 401
    err.errorCode = 'NO_SESSION'
    authService.refreshToken.mockRejectedValue(err)
    authService.register.mockResolvedValue({ email: 'a@b.com' })

    renderProvider()
    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())

    await act(async () => { await ctx.register('a@b.com', 'Password1!') })

    expect(window.localStorage.getItem('skeptik.session')).toBe(SESSION_NONE)
  })
})

describe('a refresh that loses the rotation race', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    ctx = null
  })

  const raceLoss = () =>
    Object.assign(new Error('Invalid or expired refresh token'), {
      status: 401,
      errorCode: 'INVALID_TOKEN',
    })

  // Refreshing rotates the token, so two page loads sent together leave one holding a row the
  // other just deleted. The session is alive; this one merely lost. Retrying picks up the token
  // the winner set.
  it('retries once and signs the user in', async () => {
    authService.refreshToken
      .mockRejectedValueOnce(raceLoss())
      .mockResolvedValueOnce({ accessToken: 'tok' })

    renderProvider()

    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())
    expect(authService.refreshToken).toHaveBeenCalledTimes(2)
    expect(ctx.user).toEqual({ id: 'u1', email: 'a@b.com' })
  })

  // The regression this whole change exists to prevent: recording 'none' here made a lost race a
  // permanent sign-out, because every later load then skipped the refresh entirely.
  it('records nothing even when the retry also fails', async () => {
    window.localStorage.setItem('skeptik.session', SESSION_ACTIVE)
    authService.refreshToken.mockRejectedValue(raceLoss())

    renderProvider()

    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())
    expect(authService.refreshToken).toHaveBeenCalledTimes(2)
    expect(window.localStorage.getItem('skeptik.session')).toBe(SESSION_ACTIVE)
  })

  it('gives up after one retry rather than hammering the endpoint', async () => {
    authService.refreshToken.mockRejectedValue(raceLoss())

    renderProvider()

    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument())
    expect(authService.refreshToken).toHaveBeenCalledTimes(2)
  })
})

import { createContext, useState, useEffect, useCallback } from 'react'
import * as authService from '../services/auth'
import api, {
  setAccessToken as setApiToken,
  onTokenRefreshed,
  onAuthFailure,
} from '../services/api'
import { clearDraft } from '../utils/draft'
import {
  getSessionHint,
  markSessionActive,
  clearSessionHint,
  SESSION_NONE,
} from '../utils/session'

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [accessToken, setAccessToken] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  // Helper: update token in both React state and api module.
  // Also the single writer of the session hint — every path that gains or loses a token comes
  // through here (login, Google, 2FA completion, rehydrate success and failure, logout).
  // `recordHint: false` drops the token without recording that there is no session — for the
  // cases where a refresh failed but did not tell us the session is gone.
  const updateToken = useCallback((token, { recordHint = true } = {}) => {
    setAccessToken(token)
    setApiToken(token)
    if (!recordHint) return
    if (token) markSessionActive()
    else clearSessionHint()
  }, [])

  // Register callbacks so api.js can notify us of token refresh / auth failure
  useEffect(() => {
    onTokenRefreshed((newToken) => {
      setAccessToken(newToken)
      // Module-level _accessToken is already set by the interceptor
      markSessionActive()
    })
    onAuthFailure((status) => {
      setUser(null)
      setAccessToken(null)
      // _accessToken is already cleared by the interceptor
      if (status === 401) clearSessionHint()
    })
  }, [])

  // Silent refresh on app load (rehydration)
  useEffect(() => {
    async function rehydrate() {
      // Skip only when we have positively observed that there is no session — a refresh that
      // reported NO_SESSION, or an explicit logout. An absent hint means "we don't know" and must
      // still try, or every already-signed-in user would be logged out the first time this ships.
      if (getSessionHint() === SESSION_NONE) {
        setIsLoading(false)
        return
      }

      // Two attempts, because a rejected token is usually a lost race rather than a dead session:
      // refreshing rotates the token, so two page loads sent together leave one of them holding a
      // row the other just deleted. By the retry the winner's Set-Cookie has landed, so the second
      // attempt uses the new token and succeeds. Loading stays true across both, so a lost race
      // never flashes a signed-out page on the way to being signed in.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const data = await authService.refreshToken()
          updateToken(data.accessToken)
          const profileRes = await api.get('/users/me')
          setUser(profileRes.data)
          setIsLoading(false)
          return
        } catch (err) {
          // The browser sent no refresh cookie. That is the one genuine proof of no session, and
          // the case this hint exists to spare from a pointless request on every later load.
          if (err?.errorCode === 'NO_SESSION') {
            setUser(null)
            updateToken(null)
            setIsLoading(false)
            return
          }

          if (err?.errorCode === 'INVALID_TOKEN' && attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 250))
            continue
          }

          // Everything else — a rate limit, a 5xx, a dropped connection, or a token still
          // rejected after the retry — tells us nothing certain, so record nothing. The next load
          // will try again rather than assuming the user is signed out.
          setUser(null)
          updateToken(null, { recordHint: false })
          setIsLoading(false)
          return
        }
      }
    }
    rehydrate()
  }, [updateToken])

  const handleLogin = async (email, password) => {
    const data = await authService.login(email, password)
    if (data.requires2FA) {
      return data // Don't set user/token yet — needs 2FA verification
    }
    setUser(data.user)
    updateToken(data.accessToken)
    setError(null)
    return data
  }

  const handleRegister = async (email, password) => {
    const data = await authService.register(email, password)
    // Registration no longer returns tokens — user must verify email first
    setError(null)
    return data
  }

  const handleGoogleLogin = async (credential) => {
    const data = await authService.googleLogin(credential)
    setUser(data.user)
    updateToken(data.accessToken)
    setError(null)
    return data
  }

  const handleLogout = async () => {
    try {
      await authService.logout()
    } catch {
      // Ignore logout errors
    }
    setUser(null)
    updateToken(null)
    // An explicit sign-out should not leave an unsent posting for the next person at this browser.
    clearDraft()
  }

  const completeLogin = (userData, token) => {
    setUser(userData)
    updateToken(token)
    setError(null)
  }

  const value = {
    user,
    accessToken,
    isLoading,
    error,
    login: handleLogin,
    googleLogin: handleGoogleLogin,
    register: handleRegister,
    logout: handleLogout,
    setUser,
    completeLogin,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

import { createContext, useState, useEffect, useCallback } from 'react'
import * as authService from '../services/auth'
import api, {
  setAccessToken as setApiToken,
  onTokenRefreshed,
  onAuthFailure,
} from '../services/api'

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [accessToken, setAccessToken] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  // Helper: update token in both React state and api module
  const updateToken = useCallback((token) => {
    setAccessToken(token)
    setApiToken(token)
  }, [])

  // Register callbacks so api.js can notify us of token refresh / auth failure
  useEffect(() => {
    onTokenRefreshed((newToken) => {
      setAccessToken(newToken)
      // Module-level _accessToken is already set by the interceptor
    })
    onAuthFailure(() => {
      setUser(null)
      setAccessToken(null)
      // _accessToken is already cleared by the interceptor
    })
  }, [])

  // Silent refresh on app load (rehydration)
  useEffect(() => {
    async function rehydrate() {
      try {
        const data = await authService.refreshToken()
        updateToken(data.accessToken)
        const profileRes = await api.get('/users/me')
        setUser(profileRes.data)
      } catch {
        setUser(null)
        updateToken(null)
      } finally {
        setIsLoading(false)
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

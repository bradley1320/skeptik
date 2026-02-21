import { createContext, useState, useEffect } from 'react'
import * as authService from '../services/auth'
import api from '../services/api'

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [accessToken, setAccessToken] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  // Set up axios interceptor to add Authorization header
  useEffect(() => {
    const interceptor = api.interceptors.request.use((config) => {
      if (accessToken) {
        config.headers.Authorization = `Bearer ${accessToken}`
      }
      return config
    })
    return () => api.interceptors.request.eject(interceptor)
  }, [accessToken])

  // Silent refresh on app load (rehydration)
  useEffect(() => {
    async function rehydrate() {
      try {
        const data = await authService.refreshToken()
        setAccessToken(data.accessToken)
        const profileRes = await api.get('/users/me', {
          headers: { Authorization: `Bearer ${data.accessToken}` },
        })
        setUser(profileRes.data)
      } catch {
        setUser(null)
        setAccessToken(null)
      } finally {
        setIsLoading(false)
      }
    }
    rehydrate()
  }, [])

  const handleLogin = async (email, password) => {
    const data = await authService.login(email, password)
    if (data.requires2FA) {
      return data // Don't set user/token yet — needs 2FA verification
    }
    setUser(data.user)
    setAccessToken(data.accessToken)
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
    setAccessToken(data.accessToken)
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
    setAccessToken(null)
  }

  const completeLogin = (userData, token) => {
    setUser(userData)
    setAccessToken(token)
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

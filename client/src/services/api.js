import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

// --- Module-level token & callback state ---
let _accessToken = null
let _isRefreshing = false
let _refreshSubscribers = []
let _onTokenRefreshed = null
let _onAuthFailure = null

export function setAccessToken(token) {
  _accessToken = token
}

export function onTokenRefreshed(callback) {
  _onTokenRefreshed = callback
}

export function onAuthFailure(callback) {
  _onAuthFailure = callback
}

// Request interceptor: attach access token to every request
api.interceptors.request.use((config) => {
  if (_accessToken) {
    config.headers.Authorization = `Bearer ${_accessToken}`
  }
  return config
})

// Response interceptor: auto-refresh on 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    // Attempt silent refresh when:
    // 1. Server returned 401
    // 2. This request hasn't already been retried
    // 3. This isn't the refresh endpoint itself (avoid infinite loop)
    // 4. We had an access token (user was authenticated)
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/refresh') &&
      _accessToken
    ) {
      // If another request is already refreshing, queue this one
      if (_isRefreshing) {
        return new Promise((resolve, reject) => {
          _refreshSubscribers.push({ resolve, reject })
        }).then((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`
          originalRequest._retry = true
          return api(originalRequest)
        })
      }

      originalRequest._retry = true
      _isRefreshing = true

      try {
        const { data } = await api.post('/auth/refresh')
        const newToken = data.accessToken

        _accessToken = newToken
        _isRefreshing = false

        // Resolve all queued requests with the new token
        _refreshSubscribers.forEach(({ resolve }) => resolve(newToken))
        _refreshSubscribers = []

        // Notify AuthContext so React state stays in sync
        if (_onTokenRefreshed) _onTokenRefreshed(newToken)

        // Retry the original failed request
        originalRequest.headers.Authorization = `Bearer ${newToken}`
        return api(originalRequest)
      } catch (refreshErr) {
        _isRefreshing = false
        _accessToken = null

        // Reject all queued requests
        const sessionErr = new Error('Session expired')
        sessionErr.errorCode = 'SESSION_EXPIRED'
        sessionErr.status = 401
        _refreshSubscribers.forEach(({ reject }) => reject(sessionErr))
        _refreshSubscribers = []

        // Notify AuthContext to clear auth state. The refresh's own status is passed on because
        // only a 401 proves the session is gone — a 429 or a dropped connection means we could
        // not tell, and AuthContext must not remember "no session" on that basis.
        if (_onAuthFailure) _onAuthFailure(refreshErr?.response?.status)

        return Promise.reject(sessionErr)
      }
    }

    // Standard error transformation for all other errors
    const message = error.response?.data?.message || error.message || 'An error occurred'
    const errorCode = error.response?.data?.error || 'UNKNOWN_ERROR'
    const err = new Error(message)
    err.errorCode = errorCode
    err.status = error.response?.status
    return Promise.reject(err)
  }
)

export default api

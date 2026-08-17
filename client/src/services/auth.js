import api from './api'

export async function register(email, password) {
  const response = await api.post('/auth/register', { email, password })
  return response.data
}

export async function login(email, password) {
  const response = await api.post('/auth/login', { email, password })
  return response.data
}

export async function refreshToken() {
  const response = await api.post('/auth/refresh')
  return response.data
}

export async function googleLogin(credential) {
  const response = await api.post('/auth/google', { credential })
  return response.data
}

export async function verify2FA(tempToken, code, rememberDevice) {
  const response = await api.post('/auth/verify-2fa', { tempToken, code, rememberDevice })
  return response.data
}

export async function logout() {
  await api.post('/auth/logout')
}

export async function getProfile() {
  const response = await api.get('/users/me')
  return response.data
}

export async function verifyEmail(token) {
  const response = await api.get(`/auth/verify-email?token=${encodeURIComponent(token)}`)
  return response.data
}

export async function resendVerification() {
  const response = await api.post('/auth/resend-verification')
  return response.data
}

// For someone who cannot log in because their account is unverified — the authenticated
// resend above is unreachable for them.
export async function resendVerificationPublic(email) {
  const response = await api.post('/auth/resend-verification-public', { email })
  return response.data
}

export async function forgotPassword(email) {
  const response = await api.post('/auth/forgot-password', { email })
  return response.data
}

export async function resetPassword(token, password) {
  const response = await api.post('/auth/reset-password', { token, password })
  return response.data
}

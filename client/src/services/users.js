import api from './api'

export async function getProfile() {
  const response = await api.get('/users/me')
  return response.data
}

export async function updateProfile(data) {
  const response = await api.patch('/users/me', data)
  return response.data
}

export async function changePassword(currentPassword, newPassword) {
  const response = await api.post('/users/me/password', { currentPassword, newPassword })
  return response.data
}

// Re-authentication payload: { currentPassword } for password accounts, { confirmEmail } for
// Google accounts, which have no password to check against.
export async function deleteAccount(confirmation = {}) {
  const response = await api.delete('/users/me', { data: confirmation })
  return response.data
}

export async function getUsage() {
  const response = await api.get('/users/me/usage')
  return response.data
}

// 2FA
export async function setup2FA() {
  const response = await api.post('/users/me/2fa/setup')
  return response.data
}

export async function verify2FASetup(code) {
  const response = await api.post('/users/me/2fa/verify', { code })
  return response.data
}

export async function disable2FA(code) {
  const response = await api.post('/users/me/2fa/disable', { code })
  return response.data
}

// Sessions
export async function getSessions() {
  const response = await api.get('/users/me/sessions')
  return response.data
}

export async function revokeSession(id) {
  const response = await api.delete(`/users/me/sessions/${id}`)
  return response.data
}

export async function revokeAllSessions() {
  const response = await api.delete('/users/me/sessions')
  return response.data
}

// Notifications
export async function updateNotificationPreferences(emailNotifications) {
  const response = await api.patch('/users/me/notifications', { emailNotifications })
  return response.data
}

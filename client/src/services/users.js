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

export async function deleteAccount() {
  const response = await api.delete('/users/me')
  return response.data
}

export async function getUsage() {
  const response = await api.get('/users/me/usage')
  return response.data
}

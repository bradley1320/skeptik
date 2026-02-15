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

export async function logout() {
  await api.post('/auth/logout')
}

export async function getProfile() {
  const response = await api.get('/users/me')
  return response.data
}

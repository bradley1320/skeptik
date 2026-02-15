import api from './api'

export async function createCheckoutSession(plan = 'pro') {
  const response = await api.post('/payments/checkout', { plan })
  return response.data
}

export async function createPortalSession() {
  const response = await api.post('/payments/portal')
  return response.data
}

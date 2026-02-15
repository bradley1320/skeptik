import api from './api'

export async function scanText(text) {
  const response = await api.post('/scan', { text })
  return response.data
}

export async function scanUrl(url) {
  const response = await api.post('/scan/pro', { url })
  return response.data
}

export async function getScanHistory(page = 1, limit = 10) {
  const response = await api.get('/scans', { params: { page, limit } })
  return response.data
}

export async function getScanById(id) {
  const response = await api.get(`/scans/${id}`)
  return response.data
}

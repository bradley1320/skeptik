import api from './api'

export async function scanText(text) {
  const response = await api.post('/scan', { text })
  return response.data
}

export async function scanUrl(url) {
  const response = await api.post('/scan/pro', { url })
  return response.data
}

export async function getScanHistory(page = 1, limit = 10, filters = {}) {
  const params = { page, limit }
  if (filters.search) params.search = filters.search
  if (filters.verdict) params.verdict = filters.verdict
  if (filters.inputType) params.inputType = filters.inputType
  const response = await api.get('/scans', { params })
  return response.data
}

export async function getScanById(id) {
  const response = await api.get(`/scans/${id}`)
  return response.data
}

export async function shareScan(id) {
  const response = await api.post(`/scans/${id}/share`)
  return response.data
}

export async function unshareScan(id) {
  const response = await api.delete(`/scans/${id}/share`)
  return response.data
}

export async function getSharedScan(token) {
  const response = await api.get(`/shared/${token}`)
  return response.data
}

export async function getAnalytics() {
  const response = await api.get('/scans/analytics')
  return response.data
}

export async function exportScans() {
  const response = await api.get('/scans/export', { responseType: 'blob' })
  const url = window.URL.createObjectURL(response.data)
  const a = document.createElement('a')
  a.href = url
  a.download = 'skeptik-scans.csv'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.URL.revokeObjectURL(url)
}

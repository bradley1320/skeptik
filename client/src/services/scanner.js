import api from './api'

// The scanner emits lowercase verdicts, but they are stored in a Prisma enum and come back
// uppercase (SAFE, LIKELY_SCAM, ...). Normalize on read so stored scans render the same as
// fresh ones. Analytics and the verdict filters intentionally keep the uppercase enum values.
function normalizeVerdict(scan) {
  if (!scan || typeof scan.verdict !== 'string') return scan
  return { ...scan, verdict: scan.verdict.toLowerCase() }
}

export async function scanText(text) {
  const response = await api.post('/scan', { text })
  return response.data
}

export async function getScanHistory(page = 1, limit = 10, filters = {}) {
  const params = { page, limit }
  if (filters.search) params.search = filters.search
  if (filters.verdict) params.verdict = filters.verdict
  const response = await api.get('/scans', { params })
  const data = response.data
  return { ...data, scans: Array.isArray(data.scans) ? data.scans.map(normalizeVerdict) : data.scans }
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
  return normalizeVerdict(response.data)
}

// The server runs in UTC. Sending the browser's zone makes the chart and the CSV count a
// scan on the same day the history list shows it.
function timeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export async function getAnalytics() {
  const response = await api.get('/scans/analytics', { params: { tz: timeZone() } })
  return response.data
}

export async function exportScans() {
  const response = await api.get('/scans/export', { params: { tz: timeZone() }, responseType: 'blob' })
  const url = window.URL.createObjectURL(response.data)
  const a = document.createElement('a')
  a.href = url
  a.download = 'skeptik-scans.csv'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.URL.revokeObjectURL(url)
}

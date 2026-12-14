import { describe, it, expect, vi, beforeEach } from 'vitest'
import api from './api'
import { getAnalytics, exportScans } from './scanner'

vi.mock('./api', () => ({ default: { get: vi.fn() } }))

// The server counts days in the zone it is sent; without one it falls back to UTC, and the
// chart and CSV disagree with the history list for anyone west of Greenwich in the evening.
describe('analytics and export send the browser time zone', () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

  beforeEach(() => vi.clearAllMocks())

  it('getAnalytics', async () => {
    api.get.mockResolvedValue({ data: {} })
    await getAnalytics()
    expect(api.get).toHaveBeenCalledWith('/scans/analytics', { params: { tz: zone } })
  })

  it('exportScans', async () => {
    api.get.mockResolvedValue({ data: new Blob(['Date,Verdict\n']) })
    window.URL.createObjectURL = vi.fn(() => 'blob:skeptik')
    window.URL.revokeObjectURL = vi.fn()
    await exportScans()
    expect(api.get).toHaveBeenCalledWith('/scans/export', { params: { tz: zone }, responseType: 'blob' })
  })
})

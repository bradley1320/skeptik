import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Dashboard from './Dashboard'
import { getScanHistory, exportScans, getAnalytics, shareScan } from '../services/scanner'

vi.mock('../services/scanner', () => ({
  getScanHistory: vi.fn(),
  exportScans: vi.fn(),
  getAnalytics: vi.fn(),
  shareScan: vi.fn(),
  unshareScan: vi.fn(),
}))

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }))

// recharts measures its container, which is 0x0 in jsdom, so the chart itself renders nothing.
// Every assertion below is on plain markup, never on anything recharts draws.
const scan = {
  id: 's1',
  trustScore: 85,
  verdict: 'safe',
  inputText: 'Software engineer wanted at a real company',
  flags: [],
  metadata: { flagsFound: 0 },
  createdAt: '2026-08-01T12:00:00Z',
  shareToken: null,
}

const history = { scans: [scan], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } }

function renderDashboard() {
  return render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  )
}

async function withHistory() {
  getScanHistory.mockResolvedValue(history)
  renderDashboard()
  await waitFor(() => expect(screen.getByText(/Software engineer wanted/)).toBeInTheDocument())
}

describe('Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // A failed export used to write into the shared history error state, and the render gates
  // hid the scan list whenever that was set — so a failed CSV download made the user's entire
  // history disappear, with a Retry button that re-fetched history rather than retrying the export.
  it('keeps the scan history on screen when an export fails', async () => {
    await withHistory()
    exportScans.mockRejectedValue(Object.assign(new Error('nope'), { status: 500 }))

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }))

    await waitFor(() => expect(screen.getByText(/on our end/i)).toBeInTheDocument())
    expect(screen.getByText(/Software engineer wanted/)).toBeInTheDocument()
  })

  it('clears the export message once an export succeeds', async () => {
    await withHistory()
    exportScans.mockRejectedValueOnce(Object.assign(new Error('nope'), { status: 500 }))
    fireEvent.click(screen.getByRole('button', { name: /export csv/i }))
    await waitFor(() => expect(screen.getByText(/on our end/i)).toBeInTheDocument())

    exportScans.mockResolvedValueOnce(undefined)
    fireEvent.click(screen.getByRole('button', { name: /export csv/i }))

    await waitFor(() => expect(screen.queryByText(/on our end/i)).not.toBeInTheDocument())
  })

  // Analytics swallowed its rejection, so clicking the toggle produced nothing at all: no
  // spinner, no message, no chart.
  it('reports a failed analytics load and can retry it', async () => {
    await withHistory()
    getAnalytics.mockRejectedValue(Object.assign(new Error('nope'), { status: 500 }))

    fireEvent.click(screen.getByRole('button', { name: /analytics/i }))

    await waitFor(() => expect(screen.getByText(/on our end/i)).toBeInTheDocument())
    expect(getAnalytics).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(getAnalytics).toHaveBeenCalledTimes(2))
  })

  // handleShare returned null on failure and the card did nothing with it, so a failed share
  // was indistinguishable from a successful one.
  it('reports a failed share instead of doing nothing', async () => {
    await withHistory()
    shareScan.mockRejectedValue(Object.assign(new Error('nope'), { status: 500 }))

    fireEvent.click(screen.getByRole('button', { name: /share/i }))

    await waitFor(() => expect(screen.getByText(/on our end/i)).toBeInTheDocument())
  })

  it('offers the link when it was created but could not be copied', async () => {
    await withHistory()
    shareScan.mockResolvedValue({ shareToken: 'tok123' })
    // No clipboard API, as on plain HTTP.
    const original = navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })

    fireEvent.click(screen.getByRole('button', { name: /share/i }))

    await waitFor(() => expect(screen.getByText(/tok123/)).toBeInTheDocument())
    Object.defineProperty(navigator, 'clipboard', { value: original, configurable: true })
  })

  // The pie labelled its slices outside the chart, where a long name had no room: "Critical
  // Risk (1)" ran past the card edge and showed as "l Risk (1)". Names and counts now sit in a
  // legend list, which is plain markup and so renders even where the chart itself does not.
  it('names every verdict and its count in the legend beside the pie', async () => {
    await withHistory()
    getAnalytics.mockResolvedValue({
      totalScans: 4,
      recentScanCount: 4,
      avgTrustScore: 40,
      scansOverTime: [],
      verdictDistribution: [
        { verdict: 'SCAM', count: 1 },
        { verdict: 'LIKELY_SCAM', count: 3 },
      ],
    })

    fireEvent.click(screen.getByRole('button', { name: /analytics/i }))

    const legend = await screen.findByRole('list', { name: /scans by verdict/i })
    const rows = within(legend).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual(['Critical Risk1', 'High Risk3'])
  })

  it('never labels a clean verdict Safe, in the row or the filter chip', async () => {
    await withHistory()
    // The badge on the clean row, and the chip that filters to it. The chip also covers 80-95
    // scores that carry a flag or two, so it is named for both badges.
    expect(screen.getByText('No flags')).toBeInTheDocument()
    expect(screen.getByText('Few or no flags')).toBeInTheDocument()
    expect(screen.queryByText('Safe')).not.toBeInTheDocument()
  })
})

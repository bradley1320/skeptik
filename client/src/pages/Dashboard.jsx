import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { HiOutlineSearch, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineX, HiOutlineShare, HiOutlineClipboardCheck, HiOutlineDownload } from 'react-icons/hi'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { getScanHistory, shareScan, unshareScan, getAnalytics, exportScans } from '../services/scanner'
import { useAuth } from '../hooks/useAuth'
import ScanResult from '../components/ScanResult'
import { getVerdict, VERDICT_FILTERS } from '../lib/verdict'
import { describeError } from '../lib/errors'
import MessageBanner from '../components/MessageBanner'
import Spinner from '../components/Spinner'


function formatDate(dateString) {
  try {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  } catch {
    return dateString
  }
}

function SkeletonCard() {
  return (
    <div className="glass p-4 animate-pulse">
      <div className="relative z-10 flex items-center gap-4">
        <div className="w-12 h-8 bg-raised rounded-[3px] shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <div className="h-3 bg-raised rounded-[3px] w-3/4" />
          <div className="h-3 bg-raised rounded-[3px] w-1/2" />
        </div>
        <div className="space-y-2 text-right shrink-0">
          <div className="h-3 bg-raised rounded-[3px] w-16" />
          <div className="h-4 bg-raised rounded-[3px] w-10" />
        </div>
      </div>
    </div>
  )
}

// navigator.clipboard is absent over plain HTTP and throws when permission is denied, so the
// unguarded write could reject after the link had already been created.
async function copyToClipboard(text) {
  try {
    if (!navigator.clipboard?.writeText) return false
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function ScanCard({ scan, isExpanded, onToggle, onShare, onUnshare }) {
  const flagsCount = scan.metadata?.flagsFound ?? scan.flags?.length ?? 0
  // Normalized in services/scanner.js, but stay tolerant of the raw uppercase enum.
  const verdictConfig = getVerdict(scan.verdict, flagsCount)
  // Colour the score by verdict, not by re-deriving the server's thresholds here. The old local
  // copy painted 80+ green, so the same scan showed a green score in this row and a neutral one
  // in the result card expanded directly beneath it.
  const scoreColor = verdictConfig.scoreClass
  const inputText = scan.inputText || scan.inputUrl || ''
  const truncated = inputText.length > 100 ? inputText.slice(0, 100) + '...' : inputText
  const [copied, setCopied] = useState(false)
  const [shareMessage, setShareMessage] = useState(null)

  async function handleShare(e) {
    e.stopPropagation()
    setShareMessage(null)
    try {
      const shareToken = await onShare(scan.id, scan.shareToken)
      const url = `${window.location.origin}/shared/${shareToken}`
      if (await copyToClipboard(url)) {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } else {
        // The link was created; only the copy failed. Saying "share failed" would be a lie, and
        // the user would have no way to reach a link that now exists.
        setShareMessage({ type: 'info', text: `Link ready — copy it: ${url}` })
      }
    } catch (err) {
      setShareMessage(describeError(err, 'Could not create a share link. Try again.'))
    }
  }

  async function handleUnshare(e) {
    e.stopPropagation()
    setShareMessage(null)
    try {
      await onUnshare(scan.id)
    } catch (err) {
      setShareMessage(describeError(err, 'Could not remove the share link. Try again.'))
    }
  }

  return (
    <div>
      <div className={`glass transition-colors ${isExpanded ? 'border-edge-light' : ''}`}>
        <button
          type="button"
          onClick={onToggle}
          className="relative z-10 w-full text-left cursor-pointer p-4"
        >
          <div className="flex items-center gap-4">
            <div className={`text-2xl font-mono font-bold ${scoreColor} w-12 text-center shrink-0`}>
              {scan.trustScore}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-ink-2 text-sm truncate">{truncated || 'No input text'}</p>
              <div className="flex items-center gap-2 mt-1.5">
                <span className={`inline-block px-2 py-0.5 rounded-[3px] text-[10px] font-semibold tracking-wide uppercase ${verdictConfig.badgeClass}`}>
                  {verdictConfig.shortLabel}
                </span>
                <span className="text-ink-3 text-xs">
                  {flagsCount} flag{flagsCount !== 1 ? 's' : ''}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-ink-3 text-xs">{formatDate(scan.createdAt)}</p>
            </div>
          </div>
        </button>
        <div className="relative z-10 flex justify-end gap-3 px-4 pb-3">
          {scan.shareToken && (
            <button
              onClick={handleUnshare}
              className="flex items-center gap-1 text-xs text-ink-3 hover:text-scam transition-colors"
              title="Remove shared link"
            >
              <HiOutlineX className="w-3.5 h-3.5" />
              Unshare
            </button>
          )}
          <button
            onClick={handleShare}
            className="flex items-center gap-1 text-xs text-ink-3 hover:text-signal transition-colors"
            title={copied ? 'Link copied!' : 'Copy share link'}
          >
            {copied ? <HiOutlineClipboardCheck className="w-4 h-4" /> : <HiOutlineShare className="w-4 h-4" />}
            {copied ? 'Copied!' : 'Share'}
          </button>
        </div>
        {shareMessage && (
          <div className="relative z-10 px-4 pb-3">
            <MessageBanner message={shareMessage} />
          </div>
        )}
      </div>

      {isExpanded && (
        <div className="mt-2 ml-4">
          <ScanResult result={scan} />
        </div>
      )}
    </div>
  )
}


const inputClass = 'w-full bg-[rgba(7,9,14,0.5)] border border-edge rounded-[6px] px-3.5 py-2 text-ink text-sm placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1)]'

export default function Dashboard() {
  useAuth()
  useEffect(() => { document.title = 'Dashboard — Skeptik' }, [])
  const [scans, setScans] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const [expandedId, setExpandedId] = useState(null)
  const [error, setError] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [showAnalytics, setShowAnalytics] = useState(false)
  const [exporting, setExporting] = useState(false)
  // Each of these used to share the history `error`, or have no state at all. A failed export
  // wrote into the history error and the scan list vanished with it.
  const [exportMessage, setExportMessage] = useState(null)
  const [analyticsError, setAnalyticsError] = useState(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)

  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [verdictFilter, setVerdictFilter] = useState('')

  const loadAnalytics = useCallback(() => {
    setAnalyticsLoading(true)
    setAnalyticsError(null)
    getAnalytics()
      .then(setAnalytics)
      .catch((err) => setAnalyticsError(describeError(err, 'Unable to load analytics.')))
      .finally(() => setAnalyticsLoading(false))
  }, [])

  useEffect(() => {
    // The analyticsError guard stops a failed load retrying forever; clearing it in
    // loadAnalytics is what re-arms this effect when the user presses Retry.
    if (!showAnalytics || analytics || analyticsLoading || analyticsError) return
    loadAnalytics()
  }, [showAnalytics, analytics, analyticsLoading, analyticsError, loadAnalytics])

  async function handleExport() {
    setExporting(true)
    setExportMessage(null)
    try {
      await exportScans()
    } catch (err) {
      // Its own state, not the history error: a failed download must not blank the scan list.
      setExportMessage(describeError(err, 'Export failed. Please retry.'))
    }
    setExporting(false)
  }

  function fetchScans(page, filters = {}) {
    setIsLoading(true)
    setError(null)
    getScanHistory(page, 10, filters)
      .then((data) => { setScans(data.scans); setPagination(data.pagination) })
      .catch((err) => { setError(err.message || 'Unable to load scan history. Retry or check your connection.') })
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setIsLoading(true)
      setError(null)
      try {
        const filters = {}
        if (search) filters.search = search
        if (verdictFilter) filters.verdict = verdictFilter
        const data = await getScanHistory(pagination.page, 10, filters)
        if (!cancelled) {
          setScans(data.scans)
          setPagination(data.pagination)
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to fetch scans:', err)
          setError(err.message || 'Unable to load scan history. Retry or check your connection.')
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [pagination.page, search, verdictFilter])

  function handleSearch(e) {
    e.preventDefault()
    setSearch(searchInput)
    setPagination((prev) => ({ ...prev, page: 1 }))
    setExpandedId(null)
  }

  function clearSearch() {
    setSearchInput('')
    setSearch('')
    setPagination((prev) => ({ ...prev, page: 1 }))
  }

  function handleVerdictFilter(value) {
    setVerdictFilter(value)
    setPagination((prev) => ({ ...prev, page: 1 }))
    setExpandedId(null)
  }

  function toggleExpand(scanId) {
    setExpandedId(expandedId === scanId ? null : scanId)
  }

  function goToPage(page) {
    setPagination((prev) => ({ ...prev, page }))
    setExpandedId(null)
  }

  // Both of these used to swallow their errors, so a failed share looked exactly like a
  // successful one that copied nothing. Let the rejection reach ScanCard, which is where the
  // user pressed the button and where a message can appear next to it.
  async function handleShare(scanId, existingToken) {
    if (existingToken) return existingToken
    const data = await shareScan(scanId)
    setScans((prev) => prev.map((s) => s.id === scanId ? { ...s, shareToken: data.shareToken } : s))
    return data.shareToken
  }

  async function handleUnshare(scanId) {
    await unshareScan(scanId)
    setScans((prev) => prev.map((s) => s.id === scanId ? { ...s, shareToken: null } : s))
  }

  const hasFilters = search || verdictFilter

  // Analytics rows carry the uppercase enum. Resolve each to its display label and token colour
  // once, so the chart never renders an enum or a colour that has drifted from the design tokens.
  const verdictSlices = (analytics?.verdictDistribution ?? []).map((d) => {
    const config = getVerdict(d.verdict)
    return { ...d, name: config.shortLabel, fill: config.chartColor }
  })

  const tooltipStyle = {
    backgroundColor: 'rgba(13, 17, 23, 0.9)',
    border: '1px solid rgba(59, 130, 246, 0.15)',
    borderRadius: '6px',
    fontSize: 12,
    backdropFilter: 'blur(12px)',
  }

  return (
    <div className="max-w-[720px] mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-1">
        <h1 className="font-display text-xl font-bold text-ink">Scan History</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowAnalytics(!showAnalytics)}
            className="text-[12px] font-medium text-ink-3 hover:text-signal transition-colors"
          >
            {showAnalytics ? 'Hide Analytics' : 'Analytics'}
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-1 text-[12px] font-medium text-ink-3 hover:text-signal transition-colors disabled:opacity-50"
          >
            <HiOutlineDownload className="w-3.5 h-3.5" />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      {exportMessage && (
        <MessageBanner
          message={exportMessage}
          onRetry={handleExport}
          retryLabel="Retry export"
          className="mt-3"
        />
      )}
      <p className="text-ink-3 text-sm mb-6">
        {isLoading ? 'Loading your scans...' : `${pagination.total} scan${pagination.total !== 1 ? 's' : ''}${hasFilters ? ' matching filters' : ''}`}
      </p>

      {/* Analytics section */}
      {showAnalytics && analyticsLoading && (
        <div className="glass p-12 mb-8 flex items-center justify-center">
          <Spinner />
        </div>
      )}

      {showAnalytics && analyticsError && (
        <MessageBanner message={analyticsError} onRetry={loadAnalytics} className="mb-8" />
      )}

      {showAnalytics && analytics && (
        <div className="mb-8 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {[
              { value: analytics.totalScans, label: 'Total Scans' },
              { value: analytics.recentScanCount, label: 'Last 30 Days' },
              { value: analytics.avgTrustScore ?? '—', label: 'Avg Trust Score' },
            ].map((stat) => (
              <div key={stat.label} className="glass p-4 text-center">
                <div className="relative z-10">
                  <p className="text-xl font-mono font-bold text-ink">{stat.value}</p>
                  <p className="text-[11px] text-ink-3 mt-1">{stat.label}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass p-4">
              <div className="relative z-10">
                <h3 className="text-[12px] font-semibold text-ink-2 mb-3">Scans Over Time</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={analytics.scansOverTime}>
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#636d7e' }} tickFormatter={(v) => v.slice(5)} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#636d7e' }} width={30} />
                    <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: '#636d7e' }} />
                    <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass p-4">
              <div className="relative z-10">
                <h3 className="text-[12px] font-semibold text-ink-2 mb-3">Verdict Distribution</h3>
                {analytics.verdictDistribution.length > 0 ? (
                  // Names and counts sit in a legend beside the pie, not on the slices: a label
                  // drawn outside a slice has no room to wrap, so "Critical Risk (1)" ran past
                  // the card edge and was cut to "l Risk (1)". Under sm the legend goes below
                  // the pie, where a narrow phone still has room for each name on one line.
                  <div className="flex flex-col sm:flex-row items-center gap-4 min-h-[200px]">
                    <div className="w-[140px] h-[140px] shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          {/* Mapped to display labels first: nameKey drives the tooltip, and it
                              used to be the raw enum — so the chart read "SAFE (12)" to the user. */}
                          <Pie
                            data={verdictSlices}
                            dataKey="count"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={64}
                            // The white border separates slices. A lone slice has no neighbour,
                            // so its border is just a line from the centre to the rim.
                            stroke={verdictSlices.length > 1 ? '#fff' : 'none'}
                          >
                            {verdictSlices.map((entry) => (
                              <Cell key={entry.verdict} fill={entry.fill} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={tooltipStyle} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul aria-label="Scans by verdict" className="w-full sm:w-auto sm:flex-1 min-w-0 space-y-2">
                      {verdictSlices.map((entry) => (
                        <li key={entry.verdict} className="flex items-center gap-2 text-[12px] text-ink-2">
                          <span
                            aria-hidden="true"
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: entry.fill }}
                          />
                          <span className="min-w-0">{entry.name}</span>
                          <span className="ml-auto pl-2 text-ink tabular-nums">{entry.count}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-ink-3 text-sm text-center py-16">No data yet</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search and filters */}
      <div className="space-y-3 mb-6">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3 w-4 h-4" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search scans..."
              className={inputClass + ' pl-9 pr-9'}
            />
            {searchInput && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink-2"
              >
                <HiOutlineX className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="bg-raised hover:bg-surface text-ink-2 text-sm font-medium px-4 py-2 rounded-[6px] transition-colors"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {VERDICT_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => handleVerdictFilter(f.value)}
              className={`px-3 py-1 rounded-[3px] text-[11px] font-medium transition-colors ${
                verdictFilter === f.value
                  ? 'bg-signal-deep text-white'
                  : 'bg-raised text-ink-3 border border-edge hover:border-edge-light hover:text-ink-2'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {/* Error state */}
      {!isLoading && error && (
        <div className="glass p-6 text-center" style={{ borderColor: 'rgba(239,68,68,0.2)' }}>
          <div className="relative z-10">
            <p className="text-scam">{error}</p>
            <button
              onClick={() => fetchScans(pagination.page, { search, verdict: verdictFilter })}
              className="mt-4 bg-raised hover:bg-surface text-ink font-medium px-5 py-2 rounded-[6px] transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && scans.length === 0 && (
        <div className="glass p-12 text-center">
          <div className="relative z-10">
            <HiOutlineSearch className="mx-auto text-ink-3 w-12 h-12 mb-4 opacity-50" />
            {hasFilters ? (
              <>
                <h2 className="font-display text-lg font-semibold text-ink mb-6">No results match current filters.</h2>
                <button
                  onClick={() => { clearSearch(); setVerdictFilter('') }}
                  className="bg-raised hover:bg-surface text-ink font-medium px-5 py-2.5 rounded-[6px] transition-colors"
                >
                  Clear Filters
                </button>
              </>
            ) : (
              <>
                <h2 className="font-display text-lg font-semibold text-ink mb-2">No scan history</h2>
                <p className="text-ink-3 text-sm mb-6">Scan a job posting to see results here.</p>
                <Link
                  to="/"
                  className="inline-block font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal-deep hover:bg-signal rounded-[6px] px-6 py-2.5 transition-colors"
                >
                  Check a Job Posting
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {/* Scan list */}
      {!isLoading && !error && scans.length > 0 && (
        <>
          <div className="space-y-3">
            {scans.map((scan) => (
              <ScanCard
                key={scan.id}
                scan={scan}
                isExpanded={expandedId === scan.id}
                onToggle={() => toggleExpand(scan.id)}
                onShare={handleShare}
                onUnshare={handleUnshare}
              />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-4 mt-8">
              <button
                onClick={() => goToPage(pagination.page - 1)}
                disabled={pagination.page <= 1}
                className="flex items-center gap-1 px-4 py-2 rounded-[6px] text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-raised border border-edge text-ink-2 hover:border-edge-light hover:text-ink"
              >
                <HiOutlineChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <span className="text-ink-3 text-sm font-mono">
                {pagination.page} / {pagination.totalPages}
              </span>
              <button
                onClick={() => goToPage(pagination.page + 1)}
                disabled={pagination.page >= pagination.totalPages}
                className="flex items-center gap-1 px-4 py-2 rounded-[6px] text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-raised border border-edge text-ink-2 hover:border-edge-light hover:text-ink"
              >
                Next
                <HiOutlineChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

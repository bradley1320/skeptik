import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { HiOutlineSearch, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineX, HiOutlineShare, HiOutlineClipboardCheck, HiOutlineDownload } from 'react-icons/hi'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { getScanHistory, shareScan, unshareScan, getAnalytics, exportScans } from '../services/scanner'
import { useAuth } from '../hooks/useAuth'
import ScanResult from '../components/ScanResult'

const VERDICT_CONFIG = {
  safe: { label: 'Looks Safe', badgeClass: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' },
  suspicious: { label: 'Suspicious', badgeClass: 'bg-amber-500/20 text-amber-400 border border-amber-500/30' },
  likely_scam: { label: 'Likely Scam', badgeClass: 'bg-orange-500/20 text-orange-400 border border-orange-500/30' },
  scam: { label: 'Scam Detected', badgeClass: 'bg-red-500/20 text-red-400 border border-red-500/30' },
  inconclusive: { label: 'Inconclusive', badgeClass: 'bg-slate-500/20 text-slate-400 border border-slate-500/30' },
}

const VERDICT_FILTERS = [
  { value: '', label: 'All' },
  { value: 'SAFE', label: 'Safe' },
  { value: 'SUSPICIOUS', label: 'Suspicious' },
  { value: 'LIKELY_SCAM', label: 'Likely Scam' },
  { value: 'SCAM', label: 'Scam' },
  { value: 'INCONCLUSIVE', label: 'Inconclusive' },
]

function getScoreColorClass(score) {
  if (score >= 80) return 'text-emerald-400'
  if (score >= 60) return 'text-amber-400'
  if (score >= 40) return 'text-orange-400'
  return 'text-red-400'
}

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
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 animate-pulse">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 bg-slate-700 rounded-lg shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <div className="h-4 bg-slate-700 rounded w-3/4" />
          <div className="h-3 bg-slate-700 rounded w-1/2" />
        </div>
        <div className="space-y-2 text-right shrink-0">
          <div className="h-3 bg-slate-700 rounded w-20" />
          <div className="h-5 bg-slate-700 rounded w-12" />
        </div>
      </div>
    </div>
  )
}

function ScanCard({ scan, isExpanded, onToggle, onShare, onUnshare }) {
  const verdictConfig = VERDICT_CONFIG[scan.verdict] || VERDICT_CONFIG.inconclusive
  const scoreColor = getScoreColorClass(scan.trustScore)
  const inputText = scan.inputText || scan.inputUrl || ''
  const truncated = inputText.length > 100 ? inputText.slice(0, 100) + '...' : inputText
  const flagsCount = scan.metadata?.flagsFound ?? scan.flags?.length ?? 0
  const [copied, setCopied] = useState(false)

  async function handleShare(e) {
    e.stopPropagation()
    const shareToken = await onShare(scan.id, scan.shareToken)
    if (shareToken) {
      const url = `${window.location.origin}/shared/${shareToken}`
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  async function handleUnshare(e) {
    e.stopPropagation()
    await onUnshare(scan.id)
  }

  return (
    <div>
      <div
        className={`bg-slate-800 border rounded-xl p-4 transition-colors ${
          isExpanded ? 'border-slate-600' : 'border-slate-700 hover:border-slate-600'
        }`}
      >
        <button
          type="button"
          onClick={onToggle}
          className="w-full text-left cursor-pointer"
        >
          <div className="flex items-center gap-4">
            {/* Score */}
            <div className={`text-3xl font-bold ${scoreColor} w-14 text-center shrink-0`}>
              {scan.trustScore}
            </div>

            {/* Middle: text, verdict, flags */}
            <div className="flex-1 min-w-0">
              <p className="text-slate-300 text-sm truncate">{truncated || 'No input text'}</p>
              <div className="flex items-center gap-2 mt-1.5">
                <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${verdictConfig.badgeClass}`}>
                  {verdictConfig.label}
                </span>
                <span className="text-slate-500 text-xs">
                  {flagsCount} flag{flagsCount !== 1 ? 's' : ''}
                </span>
              </div>
            </div>

            {/* Right: date, type */}
            <div className="text-right shrink-0 space-y-1">
              <p className="text-slate-400 text-xs">{formatDate(scan.createdAt)}</p>
              <span className="inline-block px-2 py-0.5 rounded text-xs font-medium bg-slate-700 text-slate-300 uppercase">
                {scan.inputType || 'text'}
              </span>
            </div>
          </div>
        </button>
        <div className="flex justify-end gap-3 mt-2">
          {scan.shareToken && (
            <button
              onClick={handleUnshare}
              className="flex items-center gap-1 text-xs text-slate-500 hover:text-red-400 transition-colors"
              title="Remove shared link"
            >
              <HiOutlineX className="w-3.5 h-3.5" />
              Unshare
            </button>
          )}
          <button
            onClick={handleShare}
            className="flex items-center gap-1 text-xs text-slate-400 hover:text-emerald-400 transition-colors"
            title={copied ? 'Link copied!' : 'Copy share link'}
          >
            {copied ? <HiOutlineClipboardCheck className="w-4 h-4" /> : <HiOutlineShare className="w-4 h-4" />}
            {copied ? 'Copied!' : 'Share'}
          </button>
        </div>
      </div>

      {/* Expanded detail */}
      {isExpanded && (
        <div className="mt-2 ml-4">
          <ScanResult result={scan} />
        </div>
      )}
    </div>
  )
}

const VERDICT_COLORS = {
  SAFE: '#34d399',
  SUSPICIOUS: '#fbbf24',
  LIKELY_SCAM: '#fb923c',
  SCAM: '#f87171',
  INCONCLUSIVE: '#94a3b8',
}

export default function Dashboard() {
  const { user } = useAuth()
  const [scans, setScans] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const [expandedId, setExpandedId] = useState(null)
  const [error, setError] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [showAnalytics, setShowAnalytics] = useState(false)
  const [exporting, setExporting] = useState(false)

  // Filter state
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [verdictFilter, setVerdictFilter] = useState('')

  useEffect(() => {
    if (!showAnalytics || analytics) return
    let cancelled = false
    getAnalytics().then((data) => { if (!cancelled) setAnalytics(data) }).catch(() => {})
    return () => { cancelled = true }
  }, [showAnalytics, analytics])

  async function handleExport() {
    setExporting(true)
    try {
      await exportScans()
    } catch {
      setError('Failed to export scans. Please try again.')
    }
    setExporting(false)
  }

  // fetchScans for retry button (not used in effect)
  function fetchScans(page, filters = {}) {
    setIsLoading(true)
    setError(null)
    getScanHistory(page, 10, filters)
      .then((data) => { setScans(data.scans); setPagination(data.pagination) })
      .catch((err) => { setError(err.message || 'Failed to load scan history') })
      .finally(() => setIsLoading(false))
  }

  // Refetch when page or filters change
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
          setError(err.message || 'Failed to load scan history')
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

  async function handleShare(scanId, existingToken) {
    if (existingToken) return existingToken
    try {
      const data = await shareScan(scanId)
      setScans((prev) => prev.map((s) => s.id === scanId ? { ...s, shareToken: data.shareToken } : s))
      return data.shareToken
    } catch {
      return null
    }
  }

  async function handleUnshare(scanId) {
    try {
      await unshareScan(scanId)
      setScans((prev) => prev.map((s) => s.id === scanId ? { ...s, shareToken: null } : s))
    } catch {
      // silently fail
    }
  }

  const hasFilters = search || verdictFilter

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold text-white">Scan History</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAnalytics(!showAnalytics)}
            className="text-sm font-medium text-slate-400 hover:text-emerald-400 transition-colors"
          >
            {showAnalytics ? 'Hide Analytics' : 'Analytics'}
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-1 text-sm font-medium text-slate-400 hover:text-emerald-400 transition-colors disabled:opacity-50"
          >
            <HiOutlineDownload className="w-4 h-4" />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>
      <p className="text-slate-400 text-sm mb-6">
        {isLoading ? 'Loading your scans...' : `${pagination.total} scan${pagination.total !== 1 ? 's' : ''}${hasFilters ? ' matching filters' : ''}`}
      </p>

      {/* Analytics section */}
      {showAnalytics && analytics && (
        <div className="mb-8 space-y-4">
          {/* Stat cards */}
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-white">{analytics.totalScans}</p>
              <p className="text-xs text-slate-400 mt-1">Total Scans</p>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-white">{analytics.recentScanCount}</p>
              <p className="text-xs text-slate-400 mt-1">Last 30 Days</p>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-white">{analytics.avgTrustScore ?? '—'}</p>
              <p className="text-xs text-slate-400 mt-1">Avg Trust Score</p>
            </div>
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Line chart: scans over time */}
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Scans Over Time</h3>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={analytics.scansOverTime}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => v.slice(5)} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#94a3b8' }} width={30} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px', fontSize: 12 }}
                    labelStyle={{ color: '#94a3b8' }}
                  />
                  <Line type="monotone" dataKey="count" stroke="#34d399" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Pie chart: verdict distribution */}
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-slate-300 mb-3">Verdict Distribution</h3>
              {analytics.verdictDistribution.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie
                      data={analytics.verdictDistribution}
                      dataKey="count"
                      nameKey="verdict"
                      cx="50%"
                      cy="50%"
                      outerRadius={70}
                      label={({ verdict, count }) => `${verdict} (${count})`}
                      labelLine={false}
                    >
                      {analytics.verdictDistribution.map((entry) => (
                        <Cell key={entry.verdict} fill={VERDICT_COLORS[entry.verdict] || '#94a3b8'} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px', fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-slate-500 text-sm text-center py-16">No data yet</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search and filters */}
      <div className="space-y-3 mb-6">
        {/* Search bar */}
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search scans..."
              className="w-full bg-slate-800 text-slate-100 border border-slate-600 rounded-lg pl-9 pr-9 py-2 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
            />
            {searchInput && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <HiOutlineX className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            Search
          </button>
        </form>

        {/* Verdict filter pills */}
        <div className="flex flex-wrap gap-2">
          {VERDICT_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => handleVerdictFilter(f.value)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                verdictFilter === f.value
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-600 hover:text-slate-300'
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
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-center">
          <p className="text-red-400">{error}</p>
          <button
            onClick={() => fetchScans(pagination.page, { search, verdict: verdictFilter })}
            className="mt-4 bg-slate-700 hover:bg-slate-600 text-white font-medium px-5 py-2 rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !error && scans.length === 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-12 text-center">
          <HiOutlineSearch className="mx-auto text-slate-500 w-16 h-16 mb-4" />
          {hasFilters ? (
            <>
              <h2 className="text-xl font-semibold text-slate-300 mb-2">No matching scans</h2>
              <p className="text-slate-400 mb-6">Try adjusting your search or filters.</p>
              <button
                onClick={() => { clearSearch(); setVerdictFilter('') }}
                className="inline-block bg-slate-700 hover:bg-slate-600 text-white font-medium px-6 py-2.5 rounded-lg transition-colors"
              >
                Clear Filters
              </button>
            </>
          ) : (
            <>
              <h2 className="text-xl font-semibold text-slate-300 mb-2">No scans yet</h2>
              <p className="text-slate-400 mb-6">Try analyzing a job posting!</p>
              <Link
                to="/"
                className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
              >
                Check a Job Posting
              </Link>
            </>
          )}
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

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-4 mt-8">
              <button
                onClick={() => goToPage(pagination.page - 1)}
                disabled={pagination.page <= 1}
                className="flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-slate-800 border border-slate-700 text-slate-300 hover:border-slate-600 hover:text-white"
              >
                <HiOutlineChevronLeft className="w-4 h-4" />
                Previous
              </button>
              <span className="text-slate-400 text-sm">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => goToPage(pagination.page + 1)}
                disabled={pagination.page >= pagination.totalPages}
                className="flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-slate-800 border border-slate-700 text-slate-300 hover:border-slate-600 hover:text-white"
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

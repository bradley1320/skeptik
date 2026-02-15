import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { HiOutlineSearch, HiOutlineChevronLeft, HiOutlineChevronRight } from 'react-icons/hi'
import { getScanHistory } from '../services/scanner'
import { useAuth } from '../hooks/useAuth'
import ScanResult from '../components/ScanResult'

const VERDICT_CONFIG = {
  safe: { label: 'Looks Safe', badgeClass: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' },
  suspicious: { label: 'Suspicious', badgeClass: 'bg-amber-500/20 text-amber-400 border border-amber-500/30' },
  likely_scam: { label: 'Likely Scam', badgeClass: 'bg-orange-500/20 text-orange-400 border border-orange-500/30' },
  scam: { label: 'Scam Detected', badgeClass: 'bg-red-500/20 text-red-400 border border-red-500/30' },
  inconclusive: { label: 'Inconclusive', badgeClass: 'bg-slate-500/20 text-slate-400 border border-slate-500/30' },
}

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

function ScanCard({ scan, isExpanded, onToggle }) {
  const verdictConfig = VERDICT_CONFIG[scan.verdict] || VERDICT_CONFIG.inconclusive
  const scoreColor = getScoreColorClass(scan.trustScore)
  const inputText = scan.inputText || scan.inputUrl || ''
  const truncated = inputText.length > 100 ? inputText.slice(0, 100) + '...' : inputText
  const flagsCount = scan.metadata?.flagsFound ?? scan.flags?.length ?? 0

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className={`w-full text-left bg-slate-800 border rounded-xl p-4 transition-colors cursor-pointer ${
          isExpanded ? 'border-slate-600' : 'border-slate-700 hover:border-slate-600'
        }`}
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

      {/* Expanded detail */}
      {isExpanded && (
        <div className="mt-2 ml-4">
          <ScanResult result={scan} />
        </div>
      )}
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const [scans, setScans] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const [expandedId, setExpandedId] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchScans(pagination.page)
  }, [pagination.page])

  async function fetchScans(page) {
    setIsLoading(true)
    setError(null)
    try {
      const data = await getScanHistory(page, 10)
      setScans(data.scans)
      setPagination(data.pagination)
    } catch (err) {
      console.error('Failed to fetch scans:', err)
      setError(err.message || 'Failed to load scan history')
    } finally {
      setIsLoading(false)
    }
  }

  function toggleExpand(scanId) {
    setExpandedId(expandedId === scanId ? null : scanId)
  }

  function goToPage(page) {
    setPagination((prev) => ({ ...prev, page }))
    setExpandedId(null)
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-white mb-2">Scan History</h1>
        <p className="text-slate-400 text-sm mb-6">Loading your scans...</p>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </div>
    )
  }

  // Error state
  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-white mb-6">Scan History</h1>
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-center">
          <p className="text-red-400">{error}</p>
          <button
            onClick={() => fetchScans(pagination.page)}
            className="mt-4 bg-slate-700 hover:bg-slate-600 text-white font-medium px-5 py-2 rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  // Empty state
  if (scans.length === 0 && pagination.total === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-white mb-6">Scan History</h1>
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-12 text-center">
          <HiOutlineSearch className="mx-auto text-slate-500 w-16 h-16 mb-4" />
          <h2 className="text-xl font-semibold text-slate-300 mb-2">No scans yet</h2>
          <p className="text-slate-400 mb-6">Try analyzing a job posting!</p>
          <Link
            to="/"
            className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
          >
            Check a Job Posting
          </Link>
        </div>
      </div>
    )
  }

  // Normal state with scans
  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-white mb-1">Scan History</h1>
      <p className="text-slate-400 text-sm mb-6">
        You've run {pagination.total} scan{pagination.total !== 1 ? 's' : ''}
      </p>

      {/* Scan list */}
      <div className="space-y-3">
        {scans.map((scan) => (
          <ScanCard
            key={scan.id}
            scan={scan}
            isExpanded={expandedId === scan.id}
            onToggle={() => toggleExpand(scan.id)}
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
    </div>
  )
}

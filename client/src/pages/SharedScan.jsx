import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getSharedScan } from '../services/scanner'
import ScanResult from '../components/ScanResult'

export default function SharedScan() {
  const { token } = useParams()
  const [scan, setScan] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function fetchScan() {
      try {
        const data = await getSharedScan(token)
        if (!cancelled) setScan(data)
      } catch (err) {
        if (!cancelled) setError(err.status === 404 ? 'This shared scan was not found or has been removed.' : err.message)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    fetchScan()
    return () => { cancelled = true }
  }, [token])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-4">Scan Not Found</h1>
        <p className="text-slate-400 mb-6">{error}</p>
        <Link
          to="/"
          className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
        >
          Go to Skeptik
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="text-center mb-8">
        <Link to="/" className="inline-flex items-center gap-2">
          <span className="text-2xl" role="img" aria-label="shield">&#x1F6E1;</span>
          <span className="text-xl font-bold tracking-tight text-white">Skeptik</span>
        </Link>
        <p className="text-slate-400 text-sm mt-2">Shared Scan Result</p>
      </div>

      <ScanResult result={scan} />

      <div className="text-center mt-8">
        <Link
          to="/"
          className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
        >
          Check Your Own Job Posting
        </Link>
      </div>
    </div>
  )
}

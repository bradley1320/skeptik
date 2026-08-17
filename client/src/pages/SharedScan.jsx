import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getSharedScan } from '../services/scanner'
import ScanResult from '../components/ScanResult'

const btnPrimary = 'inline-block font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal-deep hover:bg-signal rounded-[6px] px-6 py-2.5 transition-colors'

export default function SharedScan() {
  useEffect(() => { document.title = 'Scan result — Skeptik' }, [])

  // Belt and braces alongside robots.txt: these pages pair a named employer with an automated
  // verdict, so they should not be indexed even if a crawler reaches one directly.
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => { meta.remove() }
  }, [])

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
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-signal" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-[620px] mx-auto px-6 py-16 text-center">
        <h1 className="font-display text-xl font-bold text-ink mb-3">Scan Not Found</h1>
        <p className="text-ink-2 text-sm mb-6">{error}</p>
        <Link to="/" className={btnPrimary}>
          Go to Skeptik
        </Link>
      </div>
    )
  }

  return (
    <div className="max-w-[620px] mx-auto px-6 py-8">
      <div className="text-center mb-6">
        <p className="text-ink-3 text-sm">Shared Scan Result</p>
      </div>

      <ScanResult result={scan} />

      {/* The recipient sees categories, not quotes. Say so, rather than letting the thinner
          detail read as the whole story. */}
      <p className="text-[12px] text-ink-2 leading-relaxed mt-5 text-center">
        This shared view lists which indicators matched, but not the posting itself. Skeptik does
        not publish the text that was scanned, or name the employer.
      </p>

      <div className="text-center mt-8">
        <Link to="/" className={btnPrimary}>
          Check Your Own Job Posting
        </Link>
      </div>
    </div>
  )
}

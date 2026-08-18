import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import ScanForm from '../components/ScanForm'
import ScanResult from '../components/ScanResult'
import { useScan } from '../hooks/useScan'
import { useAuth } from '../hooks/useAuth'
import { getUsage } from '../services/users'
import MessageBanner from '../components/MessageBanner'

function Landing() {
  useEffect(() => { document.title = 'Skeptik — Job Scam Scanner' }, [])
  const { result: scanResult, isLoading, error, submitScan, retryScan, resetScan } = useScan()
  const { user } = useAuth()
  const [usage, setUsage] = useState(null)
  const [usageUnavailable, setUsageUnavailable] = useState(false)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    // Non-critical, so no banner — but say the meter is missing rather than silently hiding it.
    getUsage()
      .then((data) => { if (!cancelled) { setUsage(data); setUsageUnavailable(false) } })
      .catch(() => { if (!cancelled) setUsageUnavailable(true) })
    return () => { cancelled = true }
  }, [user, scanResult])

  return (
    <div className="flex flex-col items-center min-h-[calc(100vh-60px)] px-6 pb-20">
      <div className="w-full max-w-[620px] flex flex-col items-center justify-center flex-1 -mt-10">

        <p className="font-display font-bold text-[13px] tracking-[3px] uppercase text-ink-3 mb-8">
          Paste a job posting. Get a trust score.
        </p>

        {/* Scan card or auth prompt */}
        {!user ? (
          <div className="glass-scan w-full p-6 text-center">
            <div className="relative z-10">
              <p className="text-ink font-medium mb-1.5">Sign in to start scanning</p>
              <p className="text-ink-2 text-sm mb-5">
                Create a free account and confirm your email — it takes about a minute.
                25 scans a day, no card.
              </p>
              <div className="flex items-center justify-center gap-3">
                <Link
                  to="/signup"
                  className="font-display font-semibold text-[13px] tracking-[1.5px] uppercase text-white bg-signal-deep hover:bg-signal rounded-[6px] px-8 py-3 transition-colors"
                  style={{ boxShadow: '0 4px 20px rgba(59, 130, 246, 0.4), 0 0 40px rgba(59, 130, 246, 0.15)' }}
                >
                  Sign Up
                </Link>
                <Link
                  to="/login"
                  className="text-[13px] text-ink-2 hover:text-ink border border-edge hover:border-edge-light rounded-[6px] px-5 py-2.5 transition-colors"
                >
                  Log in
                </Link>
              </div>
            </div>
          </div>
        ) : !scanResult ? (
          <ScanForm onScan={submitScan} isLoading={isLoading} usage={usage} usageUnavailable={usageUnavailable} user={user} />
        ) : null}

        {/* Every failure now has a title, human copy, and a retry where one makes sense. */}
        {error && (
          <MessageBanner
            message={error}
            onRetry={error.retryable ? retryScan : undefined}
            retryLabel={isLoading ? 'Scanning...' : 'Try again'}
            className="w-full mt-5"
          />
        )}

        {/* Results */}
        {scanResult && (
          <div className="w-full">
            <ScanResult result={scanResult} />
            <div className="text-center mt-5">
              <button
                onClick={resetScan}
                className="text-[13px] text-ink-2 hover:text-ink border border-edge hover:border-edge-light rounded-[6px] px-5 py-2 transition-colors cursor-pointer"
              >
                Scan another
              </button>
            </div>
          </div>
        )}

        {/* Subtext */}
        {!scanResult && (
          <p className="text-center mt-5 text-[12px] text-ink-3 tracking-[0.2px]">
            Free · 25 scans/day · No data sold
          </p>
        )}
      </div>
    </div>
  )
}

export default Landing

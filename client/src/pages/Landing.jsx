import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import ScanForm from '../components/ScanForm'
import ScanResult from '../components/ScanResult'
import { useScan } from '../hooks/useScan'
import { useAuth } from '../hooks/useAuth'
import { getUsage } from '../services/users'

function Landing() {
  useEffect(() => { document.title = 'Skeptik — Job Scam Scanner' }, [])
  const { result: scanResult, isLoading, error, submitScan, resetScan } = useScan()
  const { user } = useAuth()
  const [usage, setUsage] = useState(null)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    getUsage().then((data) => { if (!cancelled) setUsage(data) }).catch(() => {})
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
          <div className="glass w-full p-6 text-center">
            <div className="relative z-10">
              <p className="text-ink font-medium mb-1.5">Sign in to start scanning</p>
              <p className="text-ink-2 text-sm mb-5">
                Create a free account to analyze job listings for scam indicators.
              </p>
              <div className="flex items-center justify-center gap-3">
                <Link
                  to="/signup"
                  className="font-display font-semibold text-[13px] tracking-[1.5px] uppercase text-white bg-signal hover:bg-signal-hover rounded-[6px] px-7 py-2.5 transition-colors"
                  style={{ boxShadow: '0 0 16px rgba(59, 130, 246, 0.2)' }}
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
          <ScanForm onScan={submitScan} isLoading={isLoading} usage={usage} user={user} />
        ) : null}

        {/* Error states */}
        {error === 'MONTHLY_LIMIT_REACHED' ? (
          <div className="glass w-full p-5 mt-5 text-center">
            <div className="relative z-10">
              <p className="text-warn font-medium text-sm mb-1">Monthly scan limit reached — resets monthly</p>
              <p className="text-ink-3 text-xs mb-3">Remove scan limits with Pro.</p>
              <Link
                to="/pricing"
                className="inline-block font-display font-semibold text-[12px] tracking-[1px] uppercase text-white bg-signal hover:bg-signal-hover rounded-[6px] px-5 py-2 transition-colors"
              >
                Upgrade
              </Link>
            </div>
          </div>
        ) : error ? (
          <div className="glass w-full p-4 mt-5 text-center">
            <p className="relative z-10 text-scam text-sm">{error}</p>
          </div>
        ) : null}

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
            Free tier: 10 scans/month · No data stored ·{' '}
            <Link to="/pricing" className="text-ink-2 border-b border-edge hover:text-ink hover:border-ink-3 transition-colors">
              Pricing
            </Link>
          </p>
        )}
      </div>

      {/* Footer */}
      <footer className="w-full text-center text-[11px] text-ink-3 tracking-[0.3px] pt-8">
        <Link to="/privacy" className="hover:text-ink-2 transition-colors">Privacy</Link>
        {' · '}
        <Link to="/terms" className="hover:text-ink-2 transition-colors">Terms</Link>
        {' · '}
        <span>&copy; 2026 Skeptik</span>
      </footer>
    </div>
  )
}

export default Landing

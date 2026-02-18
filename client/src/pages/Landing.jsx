import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import ScanForm from '../components/ScanForm'
import ScanResult from '../components/ScanResult'
import { useScan } from '../hooks/useScan'
import { useAuth } from '../hooks/useAuth'
import { getUsage } from '../services/users'

function Landing() {
  const { result: scanResult, isLoading, error, submitScan, resetScan } = useScan()
  const { user } = useAuth()
  const isPro = user?.tier?.toUpperCase() === 'PRO'
  const [usage, setUsage] = useState(null)

  useEffect(() => {
    if (user) {
      getUsage().then(setUsage).catch(() => {})
    }
  }, [user, scanResult])

  return (
    <div className="text-white">
      {/* Hero Section */}
      <section className="py-20 md:py-32">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <h1 className="text-4xl md:text-6xl font-bold leading-tight mb-6">
            Is That Job Posting a{' '}
            <span className="text-emerald-400">Scam?</span>
          </h1>
          <p className="text-lg md:text-xl text-slate-300 max-w-2xl mx-auto mb-10">
            Paste any job listing and get an instant trust score with itemized
            red flags. Free, no account required.
          </p>
          <a
            href="#scan"
            className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-8 py-3 rounded-lg text-lg transition-colors"
          >
            Check a Job Posting
          </a>
        </div>
      </section>

      {/* Scan Section */}
      <section id="scan" className="py-16 scroll-mt-20">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-10">
            Analyze a Job Posting
          </h2>

          {!scanResult && (
            <ScanForm onScan={submitScan} isLoading={isLoading} isPro={isPro} usage={usage} />
          )}

          {error === 'MONTHLY_LIMIT_REACHED' ? (
            <div className="mt-6 bg-amber-500/10 border border-amber-500/30 rounded-lg p-6 text-center">
              <p className="text-amber-300 font-medium mb-2">You've used all 5 free scans this month</p>
              <p className="text-slate-400 text-sm mb-4">Upgrade to Pro for unlimited scans, URL scanning, and more.</p>
              <Link
                to="/pricing"
                className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-6 py-2 rounded-lg transition-colors"
              >
                Upgrade to Pro
              </Link>
            </div>
          ) : error ? (
            <div className="mt-6 bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-400 text-center">
              {error}
            </div>
          ) : null}

          {scanResult && (
            <div>
              <ScanResult result={scanResult} />
              <div className="text-center mt-8">
                <button
                  onClick={resetScan}
                  className="bg-slate-700 hover:bg-slate-600 text-white font-medium px-6 py-2.5 rounded-lg transition-colors"
                >
                  Scan Another
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-20">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-14">
            How It Works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                step: '1',
                title: 'Paste',
                description: 'Paste any job listing text from an email, job board, or message.',
              },
              {
                step: '2',
                title: 'Analyze',
                description: 'Our engine checks 17 scam indicators including pay, contact info, and language patterns.',
              },
              {
                step: '3',
                title: 'Results',
                description: 'Get a trust score and a detailed breakdown of red flags and safe signals.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="bg-slate-800 border border-slate-700 rounded-xl p-8 text-center hover:border-slate-600 transition-colors"
              >
                <div className="w-12 h-12 bg-emerald-600/20 text-emerald-400 rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-5">
                  {item.step}
                </div>
                <h3 className="text-xl font-semibold mb-3">{item.title}</h3>
                <p className="text-slate-400 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Preview Section */}
      <section className="py-20">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-14">
            Simple Pricing
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto">
            {/* Free Tier */}
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 hover:border-slate-600 transition-colors">
              <h3 className="text-xl font-semibold mb-1">Free</h3>
              <p className="text-3xl font-bold mb-6">
                $0<span className="text-base font-normal text-slate-400">/month</span>
              </p>
              <ul className="space-y-3 text-slate-300">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> 5 scans per month
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Text analysis
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Basic red flags
                </li>
              </ul>
            </div>

            {/* Pro Tier */}
            <div className="bg-slate-800 border-2 border-emerald-500/50 rounded-xl p-8 relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                POPULAR
              </div>
              <h3 className="text-xl font-semibold mb-1">Pro</h3>
              <p className="text-3xl font-bold mb-6">
                $9<span className="text-base font-normal text-slate-400">/month</span>
              </p>
              <ul className="space-y-3 text-slate-300 mb-6">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Unlimited scans
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> URL scanning
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Full analysis
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Scan history
                </li>
              </ul>
              <Link
                to="/pricing"
                className="block text-center bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
              >
                Upgrade to Pro
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-10 border-t border-slate-700/50">
        <div className="max-w-6xl mx-auto px-4 text-center text-slate-500 text-sm">
          &copy; 2026 Skeptik. Protect yourself from job scams.
        </div>
      </footer>
    </div>
  )
}

export default Landing

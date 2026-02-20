import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { createCheckoutSession, createPortalSession } from '../services/payments'

const FREE_FEATURES = [
  '10 text scans per month',
  '3 URL scans per month',
  'Basic red flags',
]

const PRO_FEATURES = [
  'Unlimited scans',
  'URL scanning',
  'Full detailed analysis',
  'Scan history',
  'Priority support',
]

export default function Pricing() {
  const { user } = useAuth()
  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [portalLoading, setPortalLoading] = useState(false)
  const [error, setError] = useState(null)

  const isLoggedIn = !!user
  const isPro = user?.tier?.toUpperCase() === 'PRO'

  function safeRedirect(url) {
    try {
      const parsed = new URL(url)
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        window.location.href = url
        return
      }
    } catch { /* invalid URL */ }
    setError('Invalid redirect URL received')
  }

  const handleUpgrade = async () => {
    setError(null)
    setCheckoutLoading(true)
    try {
      const { url } = await createCheckoutSession('pro')
      safeRedirect(url)
    } catch (err) {
      setError(err.message || 'Failed to start checkout')
      setCheckoutLoading(false)
    }
  }

  const handleManageBilling = async () => {
    setError(null)
    setPortalLoading(true)
    try {
      const { url } = await createPortalSession()
      safeRedirect(url)
    } catch (err) {
      setError(err.message || 'Failed to open billing portal')
      setPortalLoading(false)
    }
  }

  return (
    <div className="text-white py-16 md:py-24">
      <div className="max-w-4xl mx-auto px-4">
        <div className="text-center mb-14">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">Choose Your Plan</h1>
          <p className="text-lg text-slate-300">
            Start free, upgrade when you need more
          </p>
        </div>

        {error && (
          <div className="mb-8 bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-400 text-center">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Free Card */}
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 flex flex-col">
            <div className="mb-6">
              <h2 className="text-xl font-semibold mb-1">Free</h2>
              <p className="text-3xl font-bold">
                $0<span className="text-base font-normal text-slate-400">/month</span>
              </p>
            </div>

            <ul className="space-y-3 text-slate-300 mb-8 flex-1">
              {FREE_FEATURES.map((feature) => (
                <li key={feature} className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> {feature}
                </li>
              ))}
            </ul>

            {isLoggedIn && !isPro ? (
              <div className="text-center py-2.5 text-sm font-medium text-slate-400 border border-slate-600 rounded-lg">
                Current Plan
              </div>
            ) : !isLoggedIn ? (
              <Link
                to="/signup"
                className="block text-center bg-slate-700 hover:bg-slate-600 text-white font-medium px-6 py-2.5 rounded-lg transition-colors"
              >
                Get Started Free
              </Link>
            ) : null}
          </div>

          {/* Pro Card */}
          <div className="bg-slate-800 border-2 border-emerald-500/50 rounded-xl p-8 relative flex flex-col">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
              POPULAR
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-semibold mb-1">Pro</h2>
              <p className="text-3xl font-bold">
                $9<span className="text-base font-normal text-slate-400">/month</span>
              </p>
            </div>

            <ul className="space-y-3 text-slate-300 mb-8 flex-1">
              {PRO_FEATURES.map((feature) => (
                <li key={feature} className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> {feature}
                </li>
              ))}
            </ul>

            {isLoggedIn && isPro ? (
              <div className="space-y-3">
                <div className="text-center py-2.5 text-sm font-medium text-emerald-400 border border-emerald-500/30 rounded-lg">
                  Current Plan
                </div>
                <button
                  onClick={handleManageBilling}
                  disabled={portalLoading}
                  className="w-full bg-slate-700 hover:bg-slate-600 disabled:bg-slate-700/50 disabled:cursor-not-allowed text-white font-medium px-6 py-2.5 rounded-lg text-sm transition-colors"
                >
                  {portalLoading ? 'Loading...' : 'Manage Subscription'}
                </button>
              </div>
            ) : isLoggedIn && !isPro ? (
              <button
                onClick={handleUpgrade}
                disabled={checkoutLoading}
                className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
              >
                {checkoutLoading ? 'Loading...' : 'Upgrade to Pro'}
              </button>
            ) : (
              <Link
                to="/signup"
                className="block text-center bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
              >
                Sign Up for Pro
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

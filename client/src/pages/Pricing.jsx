import { useState, useEffect } from 'react'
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

const btnPrimary = 'w-full font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal hover:bg-signal-hover disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] py-2.5 transition-colors cursor-pointer'
const btnSecondary = 'w-full font-display font-semibold text-[13px] tracking-[1px] uppercase text-ink-2 bg-raised hover:bg-surface rounded-[6px] py-2.5 transition-colors cursor-pointer'

export default function Pricing() {
  useEffect(() => { document.title = 'Pricing — Skeptik' }, [])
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
    <div className="py-16 md:py-24">
      <div className="max-w-[720px] mx-auto px-6">
        <div className="text-center mb-12">
          <h1 className="font-display text-3xl md:text-4xl font-bold text-ink mb-3">Choose Your Plan</h1>
          <p className="text-ink-2">Start free, upgrade when you need more.</p>
        </div>

        {error && (
          <div className="mb-8 bg-scam/10 border border-scam/20 rounded-[6px] p-3 text-scam text-sm text-center">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Free Card */}
          <div className="glass p-6 flex flex-col">
            <div className="relative z-10 flex flex-col flex-1">
              <div className="mb-5">
                <h2 className="font-display text-lg font-semibold text-ink mb-1">Free</h2>
                <p className="text-2xl font-bold text-ink">
                  $0<span className="text-sm font-normal text-ink-3">/month</span>
                </p>
              </div>

              <ul className="space-y-2.5 text-sm text-ink-2 mb-6 flex-1">
                {FREE_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-center gap-2">
                    <span className="text-ink-3">&#10003;</span> {feature}
                  </li>
                ))}
              </ul>

              {isLoggedIn && !isPro ? (
                <div className="text-center py-2.5 text-[13px] font-medium text-ink-2 border border-edge-light rounded-[6px]">
                  Current Plan
                </div>
              ) : !isLoggedIn ? (
                <Link to="/signup" className={btnSecondary + ' block text-center'}>
                  Get Started Free
                </Link>
              ) : null}
            </div>
          </div>

          {/* Pro Card */}
          <div className="glass p-6 flex flex-col relative border-signal/30" style={{ borderColor: 'rgba(59,130,246,0.3)' }}>
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-signal text-white text-[10px] font-display font-semibold tracking-[1px] uppercase px-3 py-1 rounded-[3px]">
              Popular
            </div>

            <div className="relative z-10 flex flex-col flex-1">
              <div className="mb-5">
                <h2 className="font-display text-lg font-semibold text-ink mb-1">Pro</h2>
                <p className="text-2xl font-bold text-ink">
                  $9<span className="text-sm font-normal text-ink-3">/month</span>
                </p>
              </div>

              <ul className="space-y-2.5 text-sm text-ink-2 mb-6 flex-1">
                {PRO_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-center gap-2">
                    <span className="text-signal">&#10003;</span> {feature}
                  </li>
                ))}
              </ul>

              {isLoggedIn && isPro ? (
                <div className="space-y-3">
                  <div className="text-center py-2.5 text-[13px] font-medium text-signal border border-signal/30 rounded-[6px]">
                    Current Plan
                  </div>
                  <button
                    onClick={handleManageBilling}
                    disabled={portalLoading}
                    className={btnSecondary}
                  >
                    {portalLoading ? 'Loading...' : 'Manage Subscription'}
                  </button>
                </div>
              ) : isLoggedIn && !isPro ? (
                <button
                  onClick={handleUpgrade}
                  disabled={checkoutLoading}
                  className={btnPrimary}
                >
                  {checkoutLoading ? 'Loading...' : 'Upgrade to Pro'}
                </button>
              ) : (
                <Link to="/signup" className={btnPrimary + ' block text-center'}>
                  Sign Up for Pro
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

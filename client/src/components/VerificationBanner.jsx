import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { resendVerification } from '../services/auth'

export default function VerificationBanner() {
  const { user } = useAuth()
  const [dismissed, setDismissed] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  if (!user || user.emailVerified || dismissed) return null

  const handleResend = async () => {
    setSending(true)
    try {
      await resendVerification()
      setSent(true)
    } catch {
      // Silently fail — banner stays visible
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-3">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 flex-wrap">
        <p className="text-sm text-amber-300">
          Please verify your email address. Check your inbox for a verification link.
        </p>
        <div className="flex items-center gap-3">
          {sent ? (
            <span className="text-sm text-emerald-400">Email sent!</span>
          ) : (
            <button
              onClick={handleResend}
              disabled={sending}
              className="text-sm font-medium text-amber-300 hover:text-amber-200 underline disabled:opacity-50"
            >
              {sending ? 'Sending...' : 'Resend email'}
            </button>
          )}
          <button
            onClick={() => setDismissed(true)}
            className="text-amber-400/60 hover:text-amber-300 text-lg leading-none"
            aria-label="Dismiss"
          >
            &times;
          </button>
        </div>
      </div>
    </div>
  )
}

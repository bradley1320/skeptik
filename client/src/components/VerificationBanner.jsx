import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { resendVerification } from '../services/auth'

export default function VerificationBanner() {
  const { user } = useAuth()
  const [dismissed, setDismissed] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [failure, setFailure] = useState('')

  if (!user || user.emailVerified || dismissed) return null

  const handleResend = async () => {
    setSending(true)
    setFailure('')
    try {
      await resendVerification()
      setSent(true)
    } catch (err) {
      // Was a bare `catch {}`: a rate-limited or already-verified resend produced no feedback at
      // all, so the button just reset and nothing appeared to have happened. The server returns
      // usable text for both.
      setFailure(err?.message || 'Could not send right now — try again in a few minutes.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="bg-warn/10 border-b border-warn/20 px-4 py-3">
      <div className="max-w-[720px] mx-auto flex items-center justify-between gap-4 flex-wrap">
        <p className="text-sm text-warn">
          {failure || 'Email not verified. Check your inbox or resend below.'}
        </p>
        <div className="flex items-center gap-3">
          {sent ? (
            <span className="text-sm text-safe">Sent.</span>
          ) : (
            <button
              onClick={handleResend}
              disabled={sending}
              className="text-sm font-medium text-warn hover:text-warn/80 underline disabled:opacity-50"
            >
              {sending ? 'Sending...' : 'Resend'}
            </button>
          )}
          <button
            onClick={() => setDismissed(true)}
            className="text-warn/60 hover:text-warn text-lg leading-none"
            aria-label="Dismiss"
          >
            &times;
          </button>
        </div>
      </div>
    </div>
  )
}

import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { verifyEmail, resendVerification } from '../services/auth'
import { useAuth } from '../hooks/useAuth'

const btnPrimary = 'inline-block font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal hover:bg-signal-hover disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] px-6 py-2.5 transition-colors cursor-pointer'

export default function VerifyEmail() {
  useEffect(() => { document.title = 'Verify email — Skeptik' }, [])
  const [searchParams] = useSearchParams()
  const { setUser, user } = useAuth()
  const token = searchParams.get('token')
  const [status, setStatus] = useState(token ? 'loading' : 'error')
  const [message, setMessage] = useState(token ? '' : 'Missing verification token.')
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)

  useEffect(() => {
    if (!token) return
    let cancelled = false

    verifyEmail(token)
      .then((data) => {
        if (cancelled) return
        setStatus('success')
        setMessage(data.message)
        if (user) {
          setUser({ ...user, emailVerified: true })
        }
      })
      .catch((err) => {
        if (cancelled) return
        setStatus('error')
        setMessage(err.message || 'This link is expired or invalid.')
      })
    return () => { cancelled = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleResend() {
    setResending(true)
    try {
      await resendVerification()
      setResent(true)
      setMessage('Verification email sent. Check your inbox.')
    } catch (err) {
      setMessage(err.message || 'Unable to resend. Log in and retry.')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="flex items-center justify-center px-6 py-16 min-h-[calc(100vh-60px)]">
      <div className="w-full max-w-[400px]">
        <div className="glass p-6">
          <div className="relative z-10 text-center">
            {status === 'loading' && (
              <>
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-signal mx-auto mb-4" />
                <p className="text-ink-2">Verifying...</p>
              </>
            )}

            {status === 'success' && (
              <>
                <div className="w-12 h-12 bg-safe/15 rounded-[6px] flex items-center justify-center mx-auto mb-4">
                  <span className="text-safe text-xl">&#10003;</span>
                </div>
                <h1 className="font-display text-xl font-bold text-ink mb-3">Email verified</h1>
                <p className="text-ink-2 text-sm mb-5">{message}</p>
                <Link to="/dashboard" className={btnPrimary}>
                  Go to Dashboard
                </Link>
              </>
            )}

            {status === 'error' && (
              <>
                <h1 className="font-display text-xl font-bold text-ink mb-3">Verification failed</h1>
                <p className="text-ink-2 text-sm mb-5">{message}</p>
                <div className="flex flex-col items-center gap-3">
                  {user && !resent && (
                    <button
                      onClick={handleResend}
                      disabled={resending}
                      className={btnPrimary}
                    >
                      {resending ? 'Sending...' : 'Resend Verification Email'}
                    </button>
                  )}
                  {!user && !resent && (
                    <Link to="/login" className={btnPrimary}>
                      Log in to Resend
                    </Link>
                  )}
                  <Link
                    to="/dashboard"
                    className="text-signal hover:text-signal-hover font-medium transition-colors"
                  >
                    Go to Dashboard
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

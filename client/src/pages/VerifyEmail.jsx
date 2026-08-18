import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { verifyEmail, resendVerification, resendVerificationPublic } from '../services/auth'
import { useAuth } from '../hooks/useAuth'

const btnPrimary = 'inline-block font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal-deep hover:bg-signal disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] px-6 py-2.5 transition-colors cursor-pointer'
const inputClass = 'w-full bg-[rgba(7,9,14,0.5)] border border-edge rounded-[6px] px-3.5 py-2.5 text-ink placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1)]'

// The server clears the token once it is used, so a second GET with the same link reports it as
// invalid rather than as already verified. Mail scanners and corporate link-preview services
// follow links before the recipient does, so a perfectly successful verification can land here.
// The copy has to leave room for that instead of telling a verified user their account is broken.
const DEFAULT_ERROR = 'This link has expired or has already been used.'

export default function VerifyEmail() {
  useEffect(() => { document.title = 'Verify email — Skeptik' }, [])
  const [searchParams] = useSearchParams()
  const { setUser, user } = useAuth()
  const token = searchParams.get('token')
  const [status, setStatus] = useState(token ? 'loading' : 'error')
  const [message, setMessage] = useState(token ? '' : 'Missing verification token.')
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)
  const [email, setEmail] = useState('')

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
        setMessage(err.message || DEFAULT_ERROR)
      })
    return () => { cancelled = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Signed in: the server knows who is asking.
  async function handleResend() {
    setResending(true)
    try {
      await resendVerification()
      setResent(true)
      setMessage('Verification email sent. Check your inbox.')
    } catch (err) {
      setMessage(err.message || 'Unable to resend. Please try again shortly.')
    } finally {
      setResending(false)
    }
  }

  // Signed out: nobody can tell us who this is. The failed verification response carries no
  // address, and an unverified account cannot log in to reach the authenticated resend — which is
  // what made the old "Log in to Resend" link a closed loop — so we have to ask for the email.
  async function handleResendPublic(e) {
    e.preventDefault()
    setResending(true)
    try {
      const res = await resendVerificationPublic(email)
      setResent(true)
      setMessage(res?.message || 'If that email needs verifying, a new link has been sent.')
    } catch {
      setMessage('Could not send right now. Please try again shortly.')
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
                {/* Most people open this from their mail client, with no session in this browser.
                    Sending them to a protected route just bounces them to /login unexplained. */}
                {user ? (
                  <>
                    <p className="text-ink-2 text-sm mb-5">{message}</p>
                    <Link to="/dashboard" className={btnPrimary}>
                      Go to Dashboard
                    </Link>
                  </>
                ) : (
                  <>
                    <p className="text-ink-2 text-sm mb-5">
                      Your email is verified. Log in to start scanning.
                    </p>
                    <Link to="/login" className={btnPrimary}>
                      Log In
                    </Link>
                  </>
                )}
              </>
            )}

            {status === 'error' && (
              <>
                <h1 className="font-display text-xl font-bold text-ink mb-3">Verification failed</h1>
                <p className="text-ink-2 text-sm mb-3">{message}</p>
                {!resent && (
                  <p className="text-ink-3 text-[12px] mb-5">
                    If you have already verified this address, you can just{' '}
                    <Link to="/login" className="text-signal hover:text-signal-hover">log in</Link>.
                  </p>
                )}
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
                    <form onSubmit={handleResendPublic} className="w-full text-left">
                      <label htmlFor="resend-email" className="block text-[12px] font-medium text-ink-2 mb-1">
                        Send a new link to
                      </label>
                      <input
                        id="resend-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={inputClass}
                        placeholder="you@example.com"
                      />
                      <button
                        type="submit"
                        disabled={resending || !email.trim()}
                        className={btnPrimary + ' w-full mt-3'}
                      >
                        {resending ? 'Sending...' : 'Send a new link'}
                      </button>
                    </form>
                  )}
                  <Link
                    to={user ? '/dashboard' : '/login'}
                    className="text-signal hover:text-signal-hover font-medium transition-colors"
                  >
                    {user ? 'Go to Dashboard' : 'Log in'}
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

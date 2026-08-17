import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { verify2FA, resendVerificationPublic } from '../services/auth'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

const ERROR_MESSAGES = {
  INVALID_CREDENTIALS: 'Incorrect email or password.',
  GOOGLE_ACCOUNT: 'This account uses Google sign-in. Use the Google button below.',
  EMAIL_EXISTS_LOCAL: 'Account already exists. Log in with your password.',
  EMAIL_NOT_VERIFIED: 'Email not verified. Check your inbox for the verification link.',
  INVALID_CODE: 'Invalid code. Please retry.',
  UNKNOWN_ERROR: 'Request failed. Please retry.',
}

const inputClass = 'w-full bg-[rgba(7,9,14,0.5)] border border-edge rounded-[6px] px-3.5 py-2.5 text-ink placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1)]'
const btnPrimary = 'w-full font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal hover:bg-signal-hover disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] py-2.5 transition-colors cursor-pointer'
const btnSecondary = 'w-full text-[13px] text-ink-3 hover:text-ink transition-colors cursor-pointer'

export default function Login() {
  useEffect(() => { document.title = 'Log in — Skeptik' }, [])
  const { login, googleLogin, user, isLoading: authLoading, completeLogin } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const googleBtnRef = useRef(null)
  const googleCallbackRef = useRef(null)

  const [unverified, setUnverified] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState('')

  const [needs2FA, setNeeds2FA] = useState(false)
  const [tempToken, setTempToken] = useState(null)
  const [totpCode, setTotpCode] = useState('')
  const [rememberDevice, setRememberDevice] = useState(true)

  useEffect(() => {
    // authLoading must gate this: while it is true the component renders a spinner and
    // googleBtnRef is null, so an onload firing in that window skipped renderButton and never
    // ran again. Most likely on a slow auth check with a warm Google CDN cache.
    if (!GOOGLE_CLIENT_ID || user || authLoading) return
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => {
      window.google?.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => googleCallbackRef.current?.(response),
      })
      if (googleBtnRef.current) {
        window.google?.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'filled_black',
          size: 'large',
          width: '100%',
          text: 'signin_with',
        })
      }
    }
    script.onerror = () => console.warn('Failed to load Google Sign-In SDK')
    document.head.appendChild(script)
    return () => { script.remove() }
  }, [user, authLoading])

  googleCallbackRef.current = async (response) => {
    setError('')
    setIsLoading(true)
    try {
      await googleLogin(response.credential)
      navigate('/')
    } catch (err) {
      setError(ERROR_MESSAGES[err.errorCode] || err.message || ERROR_MESSAGES.UNKNOWN_ERROR)
    } finally {
      setIsLoading(false)
    }
  }

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-signal" />
      </div>
    )
  }

  if (user) return <Navigate to="/" replace />

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (isLoading) return
    setError('')
    setIsLoading(true)
    try {
      const result = await login(email, password)
      if (result.requires2FA) {
        setNeeds2FA(true)
        setTempToken(result.tempToken)
      } else {
        navigate('/')
      }
    } catch (err) {
      setError(ERROR_MESSAGES[err.errorCode] || err.message || ERROR_MESSAGES.UNKNOWN_ERROR)
      setUnverified(err.errorCode === 'EMAIL_NOT_VERIFIED')
    } finally {
      setIsLoading(false)
    }
  }

  // Without this the account is a dead end: login is refused, and the authenticated resend
  // endpoint needs a token that only a successful login provides.
  const handleResend = async () => {
    setResendMsg('')
    setResending(true)
    try {
      const res = await resendVerificationPublic(email)
      setResendMsg(res?.message || 'If that email needs verifying, a new link has been sent.')
    } catch {
      setResendMsg('Could not send right now. Please try again shortly.')
    } finally {
      setResending(false)
    }
  }

  const handle2FASubmit = async (e) => {
    e.preventDefault()
    if (isLoading) return
    setError('')
    setIsLoading(true)
    try {
      const result = await verify2FA(tempToken, totpCode, rememberDevice)
      completeLogin(result.user, result.accessToken)
      navigate('/')
    } catch (err) {
      setError(ERROR_MESSAGES[err.errorCode] || err.message || ERROR_MESSAGES.UNKNOWN_ERROR)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex items-center justify-center px-6 py-16 min-h-[calc(100vh-60px)]">
      <div className="w-full max-w-[400px]">
        <div className="glass p-6">
          <div className="relative z-10">
            <h1 className="font-display text-xl font-bold text-ink mb-5 text-center">
              {needs2FA ? 'Two-Factor Authentication' : 'Log In'}
            </h1>

            {error && (
              <div className="mb-4 bg-scam/10 border border-scam/20 rounded-[6px] p-3 text-scam text-sm text-center">
                {error}
                {unverified && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={resending || !email.trim()}
                      className="text-signal hover:text-signal-hover underline disabled:opacity-50 cursor-pointer"
                    >
                      {resending ? 'Sending...' : 'Send a new verification link'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {resendMsg && (
              <div className="mb-4 text-ink-2 text-sm text-center">{resendMsg}</div>
            )}

            {needs2FA ? (
              <form onSubmit={handle2FASubmit} className="space-y-4">
                <p className="text-ink-2 text-sm text-center mb-1">
                  Enter the 6-digit code from your authenticator app.
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  className={`${inputClass} text-center text-2xl tracking-[0.5em] font-mono`}
                  placeholder="000000"
                  autoFocus
                />

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberDevice}
                    onChange={(e) => setRememberDevice(e.target.checked)}
                    className="w-4 h-4 rounded-[3px] border-edge bg-raised text-signal accent-signal"
                  />
                  <span className="text-sm text-ink-2">Remember this device for 30 days</span>
                </label>

                <button type="submit" disabled={isLoading || totpCode.length !== 6} className={btnPrimary}>
                  {isLoading ? 'Verifying...' : 'Verify'}
                </button>
                <button
                  type="button"
                  onClick={() => { setNeeds2FA(false); setTempToken(null); setTotpCode(''); setError('') }}
                  className={btnSecondary}
                >
                  Back to login
                </button>
              </form>
            ) : (
              <>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="email" className="block text-[12px] font-medium text-ink-2 mb-1">Email</label>
                    <input
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputClass}
                      placeholder="you@example.com"
                    />
                  </div>
                  <div>
                    <label htmlFor="password" className="block text-[12px] font-medium text-ink-2 mb-1">Password</label>
                    <input
                      id="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={inputClass}
                      placeholder="Your password"
                    />
                  </div>
                  <div className="flex justify-end">
                    <Link to="/forgot-password" className="text-[12px] text-signal hover:text-signal-hover transition-colors">
                      Forgot password?
                    </Link>
                  </div>
                  <button type="submit" disabled={isLoading} className={btnPrimary}>
                    {isLoading ? 'Logging in...' : 'Log In'}
                  </button>
                </form>

                {GOOGLE_CLIENT_ID && (
                  <>
                    <div className="relative my-5">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-edge" />
                      </div>
                      <div className="relative flex justify-center text-[11px]">
                        <span className="bg-glass-bg px-3 text-ink-3">or</span>
                      </div>
                    </div>
                    <div ref={googleBtnRef} className="flex justify-center" />
                  </>
                )}
              </>
            )}

            {!needs2FA && (
              <p className="mt-5 text-center text-[12px] text-ink-3">
                Don't have an account?{' '}
                <Link to="/signup" className="text-signal hover:text-signal-hover font-medium transition-colors">
                  Sign up
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

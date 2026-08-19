import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { resendVerificationPublic } from '../services/auth'
import PasswordRules from '../components/PasswordRules'
import { unmetPasswordRules } from '../utils/password'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

const ERROR_MESSAGES = {
  EMAIL_EXISTS: 'Account already exists.',
  EMAIL_EXISTS_LOCAL: 'Account already exists. Log in with your password.',
  UNKNOWN_ERROR: 'Request failed. Please retry.',
}

const inputClass = 'w-full bg-[rgba(7,9,14,0.5)] border border-edge rounded-[6px] px-3.5 py-2.5 text-ink placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1)]'
const btnPrimary = 'w-full font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal-deep hover:bg-signal disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] py-2.5 transition-colors cursor-pointer'

export default function Signup() {
  useEffect(() => { document.title = 'Sign up — Skeptik' }, [])
  const { register, googleLogin, user, isLoading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [registered, setRegistered] = useState(false)
  // Which address the confirmation screen is about, so returning to the form and resubmitting the
  // same one shows the confirmation again instead of a 409 telling an unverified account to log in.
  const [registeredEmail, setRegisteredEmail] = useState('')
  const [showRuleErrors, setShowRuleErrors] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState('')
  const googleBtnRef = useRef(null)
  const googleCallbackRef = useRef(null)

  useEffect(() => {
    // See Login.jsx — without authLoading here, an onload that fires during the auth check
    // finds googleBtnRef null and the button never renders.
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
          text: 'signup_with',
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

  // Declared above the `registered` branch on purpose: JSX evaluates onClick={handleResend} as the
  // element is built, so a `const` defined further down would be in its temporal dead zone and
  // throw the moment the confirmation card renders.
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

  // A mistyped address is the one signup failure with no way back: the link goes somewhere that
  // does not exist, resending sends it to the same place, and the address is now taken by an
  // account nobody can verify or delete. Returning to the form with the address still in it makes
  // the correction one edit rather than a dead end nobody realises they are in.
  const handleWrongAddress = () => {
    setRegistered(false)
    setResendMsg('')
    setError('')
  }

  if (registered) {
    return (
      <div className="flex items-center justify-center px-6 py-16 min-h-[calc(100vh-60px)]">
        <div className="w-full max-w-[400px]">
          <div className="glass p-6">
            <div className="relative z-10 text-center">
              <div className="w-12 h-12 bg-safe/15 rounded-[6px] flex items-center justify-center mx-auto mb-4">
                <span className="text-safe text-xl">&#10003;</span>
              </div>
              <h1 className="font-display text-xl font-bold text-ink mb-3">Verify your email</h1>
              {/* The address gets its own line, because a typo here is invisible and unrecoverable:
                  the link goes to an address that does not exist, and resending cannot help. */}
              <p className="text-ink-2 text-sm mb-1">We sent a verification link to</p>
              <p className="text-ink font-medium text-sm mb-3 break-all">{email}</p>
              <p className="text-ink-3 text-[12px] mb-5">
                It arrives from <span className="text-ink-2">noreply@skeptik.app</span> within a
                minute. If it is not there, check your spam or junk folder.
              </p>
              <Link to="/login" className={btnPrimary + ' inline-block text-center'}>
                Go to Login
              </Link>
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="mt-4 text-[13px] text-ink-2 hover:text-ink underline underline-offset-2 disabled:text-ink-3 disabled:no-underline disabled:cursor-not-allowed cursor-pointer"
              >
                {resending ? 'Sending...' : 'Send it again'}
              </button>
              {resendMsg && <p className="mt-3 text-[12px] text-ink-2">{resendMsg}</p>}
              <p className="mt-5 pt-4 border-t border-edge text-[12px] text-ink-3">
                Mistyped it?{' '}
                <button
                  type="button"
                  onClick={handleWrongAddress}
                  className="text-signal hover:text-signal-hover underline underline-offset-2 cursor-pointer"
                >
                  Sign up with a different address
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const validate = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.')
      return false
    }
    // All five server rules, checked here so a password the server would reject never becomes a
    // request. Each rejected request used to cost an auth rate-limit attempt.
    if (unmetPasswordRules(password).length > 0) {
      setShowRuleErrors(true)
      setError('Your password does not meet all the requirements below.')
      return false
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return false
    }
    return true
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (isLoading) return
    setError('')
    // Came back to fix a typo and did not change anything: the account already exists and is
    // theirs, so return them to the confirmation rather than to "account already exists".
    if (registeredEmail && email.trim().toLowerCase() === registeredEmail.trim().toLowerCase()) {
      setRegistered(true)
      return
    }
    if (!validate()) return
    setIsLoading(true)
    try {
      await register(email, password)
      setRegisteredEmail(email)
      setRegistered(true)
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
              Create Account
            </h1>

            {error && (
              <div className="mb-4 bg-scam/10 border border-scam/20 rounded-[6px] p-3 text-scam text-sm text-center">
                {error}
              </div>
            )}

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
                  placeholder="Create a password"
                  aria-describedby="password-rules"
                />
                <PasswordRules id="password-rules" password={password} showErrors={showRuleErrors} />
              </div>
              <div>
                <label htmlFor="confirmPassword" className="block text-[12px] font-medium text-ink-2 mb-1">Confirm Password</label>
                <input
                  id="confirmPassword"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={inputClass}
                  placeholder="Confirm your password"
                />
              </div>
              {/* Clickwrap: the accuracy disclaimer in Terms §3 is the one users most need to
                  have been shown, and until now nothing presented it before they signed up. */}
              <p className="text-[11px] text-ink-3 leading-relaxed">
                By creating an account you confirm you are 16 or older and agree to our{' '}
                <Link to="/terms" className="text-ink-2 underline hover:text-ink transition-colors">Terms</Link>
                {' '}and{' '}
                <Link to="/privacy" className="text-ink-2 underline hover:text-ink transition-colors">Privacy Policy</Link>.
                Skeptik reports scam signals and can be wrong in both directions.
              </p>
              <button type="submit" disabled={isLoading} className={btnPrimary}>
                {isLoading ? 'Creating account...' : 'Create Account'}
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

            <p className="mt-5 text-center text-[12px] text-ink-3">
              Already have an account?{' '}
              <Link to="/login" className="text-signal hover:text-signal-hover font-medium transition-colors">
                Log in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

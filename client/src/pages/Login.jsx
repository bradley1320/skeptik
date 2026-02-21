import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { verify2FA } from '../services/auth'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

const ERROR_MESSAGES = {
  INVALID_CREDENTIALS: 'Invalid email or password.',
  GOOGLE_ACCOUNT: 'This account uses Google sign-in. Please use the Google button to log in.',
  EMAIL_EXISTS_LOCAL: 'An account with this email already exists. Please log in with your password.',
  EMAIL_NOT_VERIFIED: 'Please verify your email before logging in. Check your inbox for a verification link.',
  INVALID_CODE: 'Invalid verification code. Please try again.',
  UNKNOWN_ERROR: 'Something went wrong. Please try again.',
}

export default function Login() {
  const { login, googleLogin, user, isLoading: authLoading, completeLogin } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const googleBtnRef = useRef(null)
  const googleCallbackRef = useRef(null)

  // 2FA state
  const [needs2FA, setNeeds2FA] = useState(false)
  const [tempToken, setTempToken] = useState(null)
  const [totpCode, setTotpCode] = useState('')
  const [rememberDevice, setRememberDevice] = useState(true)

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || user) return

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
    script.onerror = () => {
      console.warn('Failed to load Google Sign-In SDK')
    }
    document.head.appendChild(script)
    return () => { script.remove() }
  }, [user])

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
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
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
    } finally {
      setIsLoading(false)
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
    <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2">
            <span className="text-2xl" role="img" aria-label="shield">&#x1F6E1;</span>
            <span className="text-xl font-bold tracking-tight text-white">Skeptik</span>
          </Link>
        </div>

        <div className="bg-slate-800 border border-slate-700 rounded-xl p-8">
          <h1 className="text-2xl font-bold text-white mb-6 text-center">
            {needs2FA ? 'Two-Factor Authentication' : 'Log In'}
          </h1>

          {error && (
            <div className="mb-4 bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm text-center">
              {error}
            </div>
          )}

          {needs2FA ? (
            <form onSubmit={handle2FASubmit} className="space-y-4">
              <p className="text-slate-400 text-sm text-center mb-2">
                Enter the 6-digit code from your authenticator app.
              </p>
              <div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-3 text-white text-center text-2xl tracking-[0.5em] font-mono placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  placeholder="000000"
                  autoFocus
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberDevice}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-600 bg-slate-700 text-emerald-500 focus:ring-emerald-500 focus:ring-offset-0"
                />
                <span className="text-sm text-slate-400">Remember this device for 30 days</span>
              </label>

              <button
                type="submit"
                disabled={isLoading || totpCode.length !== 6}
                className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors"
              >
                {isLoading ? 'Verifying...' : 'Verify'}
              </button>

              <button
                type="button"
                onClick={() => { setNeeds2FA(false); setTempToken(null); setTotpCode(''); setError('') }}
                className="w-full text-slate-400 hover:text-slate-300 text-sm transition-colors"
              >
                Back to login
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                    placeholder="you@example.com"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-slate-300 mb-1">
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                    placeholder="Your password"
                  />
                </div>

                <div className="flex justify-end">
                  <Link to="/forgot-password" className="text-sm text-emerald-400 hover:text-emerald-300">
                    Forgot password?
                  </Link>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/50 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg transition-colors"
                >
                  {isLoading ? 'Logging in...' : 'Log In'}
                </button>
              </form>

              {GOOGLE_CLIENT_ID && (
                <>
                  <div className="relative my-6">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-600" />
                    </div>
                    <div className="relative flex justify-center text-sm">
                      <span className="bg-slate-800 px-3 text-slate-400">or</span>
                    </div>
                  </div>
                  <div ref={googleBtnRef} className="flex justify-center" />
                </>
              )}
            </>
          )}

          {!needs2FA && (
            <p className="mt-6 text-center text-sm text-slate-400">
              Don't have an account?{' '}
              <Link to="/signup" className="text-emerald-400 hover:text-emerald-300 font-medium">
                Sign up
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

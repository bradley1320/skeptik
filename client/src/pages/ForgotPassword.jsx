import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { forgotPassword } from '../services/auth'

const inputClass = 'w-full bg-[rgba(7,9,14,0.5)] border border-edge rounded-[6px] px-3.5 py-2.5 text-ink placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1)]'
const btnPrimary = 'w-full font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal hover:bg-signal-hover disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] py-2.5 transition-colors cursor-pointer'

export default function ForgotPassword() {
  useEffect(() => { document.title = 'Forgot password — Skeptik' }, [])
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)
    try {
      await forgotPassword(email)
      setSubmitted(true)
    } catch (err) {
      setError(err.message || 'Request failed. Please retry.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex items-center justify-center px-6 py-16 min-h-[calc(100vh-60px)]">
      <div className="w-full max-w-[400px]">
        <div className="glass p-6">
          <div className="relative z-10">
            {submitted ? (
              <div className="text-center">
                <h1 className="font-display text-xl font-bold text-ink mb-3">Check your email</h1>
                <p className="text-ink-2 text-sm mb-5">
                  If this email is registered, a reset link has been sent.
                </p>
                <Link
                  to="/login"
                  className="text-signal hover:text-signal-hover font-medium transition-colors"
                >
                  Back to Log In
                </Link>
              </div>
            ) : (
              <>
                <h1 className="font-display text-xl font-bold text-ink mb-2 text-center">Forgot Password</h1>
                <p className="text-ink-2 text-sm text-center mb-5">
                  Enter your email to receive a reset link.
                </p>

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
                  <button type="submit" disabled={isLoading} className={btnPrimary}>
                    {isLoading ? 'Sending...' : 'Send Reset Link'}
                  </button>
                </form>

                <p className="mt-5 text-center text-[12px] text-ink-3">
                  Remember your password?{' '}
                  <Link to="/login" className="text-signal hover:text-signal-hover font-medium transition-colors">
                    Log in
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

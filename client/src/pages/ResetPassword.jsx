import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { resetPassword } from '../services/auth'
import PasswordRules from '../components/PasswordRules'
import { unmetPasswordRules } from '../utils/password'

const inputClass = 'w-full bg-[rgba(7,9,14,0.5)] border border-edge rounded-[6px] px-3.5 py-2.5 text-ink placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1)]'
const btnPrimary = 'w-full font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal-deep hover:bg-signal disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] py-2.5 transition-colors cursor-pointer'

export default function ResetPassword() {
  useEffect(() => { document.title = 'Reset password — Skeptik' }, [])
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [showRuleErrors, setShowRuleErrors] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    // This page used to check length, number and special but not case, so `password1!` passed
    // here and still took a 400 from the server — on a page reachable only from a one-hour token.
    if (unmetPasswordRules(password).length > 0) {
      setShowRuleErrors(true)
      setError('Your password does not meet all the requirements below.')
      return
    }

    setIsLoading(true)
    try {
      await resetPassword(token, password)
      setSuccess(true)
    } catch (err) {
      setError(err.message || 'Request failed. Please retry.')
    } finally {
      setIsLoading(false)
    }
  }

  if (!token) {
    return (
      <div className="flex items-center justify-center px-6 py-16 min-h-[calc(100vh-60px)]">
        <div className="w-full max-w-[400px]">
          <div className="glass p-6">
            <div className="relative z-10 text-center">
              <h1 className="font-display text-xl font-bold text-ink mb-3">Invalid Link</h1>
              <p className="text-ink-2 text-sm mb-5">Invalid or expired reset link.</p>
              <Link
                to="/forgot-password"
                className="text-signal hover:text-signal-hover font-medium transition-colors"
              >
                Request a new reset link
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-center px-6 py-16 min-h-[calc(100vh-60px)]">
      <div className="w-full max-w-[400px]">
        <div className="glass p-6">
          <div className="relative z-10">
            {success ? (
              <div className="text-center">
                <div className="w-12 h-12 bg-safe/15 rounded-[6px] flex items-center justify-center mx-auto mb-4">
                  <span className="text-safe text-xl">&#10003;</span>
                </div>
                <h1 className="font-display text-xl font-bold text-ink mb-3">Password updated</h1>
                <p className="text-ink-2 text-sm mb-5">Your password has been changed. All sessions have been revoked.</p>
                <Link to="/login" className={btnPrimary + ' inline-block text-center'}>
                  Log In
                </Link>
              </div>
            ) : (
              <>
                <h1 className="font-display text-xl font-bold text-ink mb-2 text-center">Reset Password</h1>
                <p className="text-ink-2 text-sm text-center mb-5">
                  Set a new password.
                </p>

                {error && (
                  <div className="mb-4 bg-scam/10 border border-scam/20 rounded-[6px] p-3 text-scam text-sm text-center">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="password" className="block text-[12px] font-medium text-ink-2 mb-1">New Password</label>
                    <input
                      id="password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={inputClass}
                      placeholder="New password"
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
                      placeholder="Confirm new password"
                    />
                  </div>
                  <button type="submit" disabled={isLoading} className={btnPrimary}>
                    {isLoading ? 'Resetting...' : 'Reset Password'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

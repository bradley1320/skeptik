import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { verifyEmail } from '../services/auth'
import { useAuth } from '../hooks/useAuth'

export default function VerifyEmail() {
  const [searchParams] = useSearchParams()
  const { setUser, user } = useAuth()
  const [status, setStatus] = useState('loading') // loading | success | error
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    const token = searchParams.get('token')
    if (!token) {
      setStatus('error')
      setMessage('No verification token provided.')
      return
    }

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
        setMessage(err.message || 'Verification failed. The link may be expired or invalid.')
      })
    return () => { cancelled = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 text-center">
          {status === 'loading' && (
            <>
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-500 mx-auto mb-4"></div>
              <p className="text-slate-300">Verifying your email...</p>
            </>
          )}

          {status === 'success' && (
            <>
              <div className="text-4xl mb-4">&#x2705;</div>
              <h1 className="text-2xl font-bold text-white mb-2">Email Verified!</h1>
              <p className="text-slate-400 mb-6">{message}</p>
              <Link
                to="/dashboard"
                className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
              >
                Go to Dashboard
              </Link>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="text-4xl mb-4">&#x274C;</div>
              <h1 className="text-2xl font-bold text-white mb-2">Verification Failed</h1>
              <p className="text-slate-400 mb-6">{message}</p>
              <Link
                to="/dashboard"
                className="inline-block text-emerald-400 hover:text-emerald-300 font-medium"
              >
                Go to Dashboard
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

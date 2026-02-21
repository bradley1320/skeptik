import { useState } from 'react'
import { resendVerification } from '../services/auth'

const MAX_LENGTH = 50000
const WARN_LENGTH = 45000

function ScanForm({ onScan, isLoading, usage, user }) {
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState('')
  const [mode, setMode] = useState('text')
  const [text, setText] = useState('')
  const [url, setUrl] = useState('')
  const [validationError, setValidationError] = useState('')

  if (user && !user.emailVerified) {
    const handleResend = async () => {
      setResending(true)
      setResendMsg('')
      try {
        await resendVerification()
        setResendMsg('Verification email sent! Check your inbox.')
      } catch {
        setResendMsg('Could not resend. Please try again later.')
      } finally {
        setResending(false)
      }
    }

    return (
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-6 text-center">
        <p className="text-amber-300 font-medium mb-2">Email verification required</p>
        <p className="text-slate-400 text-sm mb-4">
          Check your email to verify your account before scanning.
        </p>
        <button
          onClick={handleResend}
          disabled={resending}
          className="text-emerald-400 hover:text-emerald-300 text-sm font-medium underline disabled:opacity-50"
        >
          {resending ? 'Sending...' : 'Resend verification email'}
        </button>
        {resendMsg && <p className="text-slate-400 text-xs mt-2">{resendMsg}</p>}
      </div>
    )
  }

  const charCount = text.length
  const isOverWarn = charCount > WARN_LENGTH
  const isOverMax = charCount > MAX_LENGTH

  const handleSubmit = (e) => {
    e.preventDefault()
    setValidationError('')

    if (mode === 'url') {
      const trimmed = url.trim()
      if (!trimmed) {
        setValidationError('Please enter a URL')
        return
      }
      if (!/^https?:\/\/.+/i.test(trimmed)) {
        setValidationError('Please enter a valid URL starting with http:// or https://')
        return
      }
      onScan({ url: trimmed })
    } else {
      if (!text.trim()) {
        setValidationError('Please paste a job posting first')
        return
      }
      if (text.length > MAX_LENGTH) {
        setValidationError('Text exceeds maximum length of 50,000 characters')
        return
      }
      onScan({ text: text.trim() })
    }
  }

  const handleTextChange = (e) => {
    setText(e.target.value)
    if (validationError) setValidationError('')
  }

  const handleUrlChange = (e) => {
    setUrl(e.target.value)
    if (validationError) setValidationError('')
  }

  const charCountColor = isOverMax
    ? 'text-red-400'
    : isOverWarn
      ? 'text-yellow-400'
      : 'text-slate-500'

  const isTextDisabled = !text.trim() || isLoading || isOverMax
  const isUrlDisabled = !url.trim() || isLoading

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Mode toggle tabs */}
      <div className="flex rounded-lg overflow-hidden border border-slate-600">
        <button
          type="button"
          onClick={() => { setMode('text'); setValidationError('') }}
          className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
            mode === 'text'
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-800 text-slate-400 hover:text-slate-300'
          }`}
        >
          Paste Text
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('url')
            setValidationError('')
          }}
          className={`flex-1 py-2.5 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            mode === 'url'
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-800 text-slate-400 hover:text-slate-300'
          }`}
        >
          Scan URL
        </button>
      </div>

      {/* Text mode */}
      {mode === 'text' && (
        <div className="relative">
          <textarea
            value={text}
            onChange={handleTextChange}
            placeholder="Paste a job posting here to check if it's a scam..."
            rows={7}
            className="w-full bg-slate-800 text-slate-100 border border-slate-600 rounded-lg px-4 py-3 resize-y placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-shadow"
          />
          <span className={`absolute bottom-3 right-3 text-xs font-mono ${charCountColor}`}>
            {charCount.toLocaleString()} / {MAX_LENGTH.toLocaleString()}
          </span>
        </div>
      )}

      {/* URL mode */}
      {mode === 'url' && (
        <div className="space-y-2">
          <input
            type="text"
            value={url}
            onChange={handleUrlChange}
            placeholder="https://example.com/job-posting"
            className="w-full bg-slate-800 text-slate-100 border border-slate-600 rounded-lg px-4 py-3 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-shadow"
          />
          <p className="text-slate-500 text-xs">
            Works best with static job pages. Dynamic sites (LinkedIn, Indeed) may need text paste instead.
          </p>
        </div>
      )}

      {validationError && (
        <p className="text-red-400 text-sm">{validationError}</p>
      )}

      <button
        type="submit"
        disabled={mode === 'url' ? isUrlDisabled : isTextDisabled}
        className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-lg transition-colors"
      >
        {isLoading ? (
          <>
            <svg
              className="animate-spin h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Analyzing...
          </>
        ) : mode === 'url' ? (
          'Scan URL'
        ) : (
          'Analyze Posting'
        )}
      </button>

      {/* Usage indicator */}
      {usage && usage.textLimit != null && (
        <div className="flex items-center justify-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <div className="w-16 h-1.5 bg-slate-700 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  usage.textUsed >= usage.textLimit ? 'bg-red-500' : usage.textUsed >= usage.textLimit - 1 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, (usage.textUsed / usage.textLimit) * 100)}%` }}
              />
            </div>
            <span className={usage.textUsed >= usage.textLimit ? 'text-red-400' : 'text-slate-500'}>
              {usage.textUsed}/{usage.textLimit} text
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-16 h-1.5 bg-slate-700 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  usage.urlUsed >= usage.urlLimit ? 'bg-red-500' : usage.urlUsed >= usage.urlLimit - 1 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, (usage.urlUsed / usage.urlLimit) * 100)}%` }}
              />
            </div>
            <span className={usage.urlUsed >= usage.urlLimit ? 'text-red-400' : 'text-slate-500'}>
              {usage.urlUsed}/{usage.urlLimit} URL
            </span>
          </div>
        </div>
      )}
      {usage && usage.textLimit == null && (
        <p className="text-center text-slate-500 text-xs">Unlimited scans with Pro</p>
      )}
    </form>
  )
}

export default ScanForm

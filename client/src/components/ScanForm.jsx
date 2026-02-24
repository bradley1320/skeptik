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
        setResendMsg('Unable to resend. Please retry.')
      } finally {
        setResending(false)
      }
    }

    return (
      <div className="glass w-full p-6 text-center">
        <div className="relative z-10">
          <p className="text-warn font-medium text-sm mb-1.5">Email verification required</p>
          <p className="text-ink-2 text-sm mb-4">
            Check your email to verify your account before scanning.
          </p>
          <button
            onClick={handleResend}
            disabled={resending}
            className="text-signal hover:text-signal-hover text-sm font-medium underline disabled:opacity-50 cursor-pointer"
          >
            {resending ? 'Sending...' : 'Resend verification email'}
          </button>
          {resendMsg && <p className="text-ink-3 text-xs mt-2">{resendMsg}</p>}
        </div>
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
    ? 'text-scam'
    : isOverWarn
      ? 'text-warn'
      : 'text-ink-3'

  const isTextDisabled = !text.trim() || isLoading || isOverMax
  const isUrlDisabled = !url.trim() || isLoading

  return (
    <form onSubmit={handleSubmit} className="glass w-full p-5">
      <div className="relative z-10 space-y-3">
        {/* Mode toggle */}
        <div className="flex rounded-[3px] overflow-hidden border border-edge">
          <button
            type="button"
            onClick={() => { setMode('text'); setValidationError('') }}
            className={`flex-1 py-2 text-[12px] font-mono font-medium uppercase tracking-[0.5px] transition-colors cursor-pointer ${
              mode === 'text'
                ? 'bg-signal/10 text-ink border-r border-signal/20'
                : 'bg-transparent text-ink-3 hover:text-ink-2 border-r border-edge'
            }`}
          >
            Paste Text
          </button>
          <button
            type="button"
            onClick={() => { setMode('url'); setValidationError('') }}
            className={`flex-1 py-2 text-[12px] font-mono font-medium uppercase tracking-[0.5px] transition-colors cursor-pointer ${
              mode === 'url'
                ? 'bg-signal/10 text-ink'
                : 'bg-transparent text-ink-3 hover:text-ink-2'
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
              placeholder="Paste the full text of a job listing here..."
              spellCheck="false"
              style={{ minHeight: '150px', maxHeight: '400px' }}
              className="w-full bg-[rgba(7,9,14,0.5)] text-ink border border-edge rounded-[6px] px-3.5 py-3 resize-y font-body text-[14px] font-light leading-relaxed placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1),inset_0_0_20px_rgba(59,130,246,0.03)]"
            />
          </div>
        )}

        {/* URL mode */}
        {mode === 'url' && (
          <div>
            <input
              type="text"
              value={url}
              onChange={handleUrlChange}
              placeholder="https://example.com/job-posting"
              className="w-full bg-[rgba(7,9,14,0.5)] text-ink border border-edge rounded-[6px] px-3.5 py-3 font-body text-[14px] font-light placeholder-ink-3 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.1),inset_0_0_20px_rgba(59,130,246,0.03)]"
            />
            <p className="text-ink-3 text-[11px] mt-1.5">
              Works best with static job pages. Dynamic sites may need text paste.
            </p>
          </div>
        )}

        {validationError && (
          <p className="text-scam text-sm">{validationError}</p>
        )}

        {/* Controls row */}
        <div className="flex items-center justify-between">
          {mode === 'text' ? (
            <span className={`font-mono text-[11px] ${charCountColor}`}>
              {charCount.toLocaleString()} chars
            </span>
          ) : (
            <span />
          )}

          <button
            type="submit"
            disabled={mode === 'url' ? isUrlDisabled : isTextDisabled}
            className="font-display font-semibold text-[13px] tracking-[1.5px] uppercase text-white bg-signal hover:bg-signal-hover disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed disabled:shadow-none rounded-[6px] px-7 py-2.5 transition-[background,box-shadow,transform] cursor-pointer active:scale-[0.98]"
            style={{ boxShadow: (mode === 'url' ? !isUrlDisabled : !isTextDisabled) ? '0 0 16px rgba(59, 130, 246, 0.2)' : 'none' }}
          >
            {isLoading ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Scanning...
              </span>
            ) : mode === 'url' ? (
              'Scan URL'
            ) : (
              'Analyze Posting'
            )}
          </button>
        </div>

        {/* Usage indicator */}
        {usage && usage.textLimit != null && (
          <div className="flex items-center justify-center gap-3 text-[11px] font-mono pt-1">
            <div className="flex items-center gap-1.5">
              <div className="w-14 h-1 bg-raised rounded-[3px] overflow-hidden">
                <div
                  className={`h-full rounded-[3px] transition-all ${
                    usage.textUsed >= usage.textLimit ? 'bg-scam' : usage.textUsed >= usage.textLimit - 1 ? 'bg-warn' : 'bg-safe'
                  }`}
                  style={{ width: `${Math.min(100, (usage.textUsed / usage.textLimit) * 100)}%` }}
                />
              </div>
              <span className={usage.textUsed >= usage.textLimit ? 'text-scam' : 'text-ink-3'}>
                {usage.textUsed}/{usage.textLimit} text
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-14 h-1 bg-raised rounded-[3px] overflow-hidden">
                <div
                  className={`h-full rounded-[3px] transition-all ${
                    usage.urlUsed >= usage.urlLimit ? 'bg-scam' : usage.urlUsed >= usage.urlLimit - 1 ? 'bg-warn' : 'bg-safe'
                  }`}
                  style={{ width: `${Math.min(100, (usage.urlUsed / usage.urlLimit) * 100)}%` }}
                />
              </div>
              <span className={usage.urlUsed >= usage.urlLimit ? 'text-scam' : 'text-ink-3'}>
                {usage.urlUsed}/{usage.urlLimit} URL
              </span>
            </div>
          </div>
        )}
        {usage && usage.textLimit == null && (
          <p className="text-center text-ink-3 text-[11px] font-mono pt-1">Unlimited scans with Pro</p>
        )}
      </div>
    </form>
  )
}

export default ScanForm

import { useState } from 'react'
import { resendVerification } from '../services/auth'

const MAX_LENGTH = 50000
const WARN_LENGTH = 45000

function ScanForm({ onScan, isLoading, usage, user }) {
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState('')
  const [text, setText] = useState('')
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

  const handleTextChange = (e) => {
    setText(e.target.value)
    if (validationError) setValidationError('')
  }

  const charCountColor = isOverMax
    ? 'text-scam'
    : isOverWarn
      ? 'text-warn'
      : 'text-ink-3'

  const isDisabled = !text.trim() || isLoading || isOverMax

  return (
    <form onSubmit={handleSubmit} className="glass w-full p-5">
      <div className="relative z-10 space-y-3">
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

        {validationError && (
          <p className="text-scam text-sm">{validationError}</p>
        )}

        {/* Controls row */}
        <div className="flex items-center justify-between">
          <span className={`font-mono text-[11px] ${charCountColor}`}>
            {charCount.toLocaleString()} chars
          </span>

          <button
            type="submit"
            disabled={isDisabled}
            className="font-display font-semibold text-[13px] tracking-[1.5px] uppercase text-white bg-signal hover:bg-signal-hover disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed disabled:shadow-none rounded-[6px] px-7 py-2.5 transition-[background,box-shadow,transform] cursor-pointer active:scale-[0.98]"
            style={{ boxShadow: !isDisabled ? '0 0 16px rgba(59, 130, 246, 0.2)' : 'none' }}
          >
            {isLoading ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Scanning...
              </span>
            ) : (
              'Analyze Posting'
            )}
          </button>
        </div>

        {/* Usage indicator */}
        {usage && usage.limit != null && (
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono pt-1">
            <div className="w-14 h-1 bg-raised rounded-[3px] overflow-hidden">
              <div
                className={`h-full rounded-[3px] transition-all ${
                  usage.used >= usage.limit ? 'bg-scam' : usage.used >= usage.limit - 2 ? 'bg-warn' : 'bg-safe'
                }`}
                style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }}
              />
            </div>
            <span className={usage.used >= usage.limit ? 'text-scam' : 'text-ink-3'}>
              {usage.used}/{usage.limit} today
            </span>
          </div>
        )}
      </div>
    </form>
  )
}

export default ScanForm

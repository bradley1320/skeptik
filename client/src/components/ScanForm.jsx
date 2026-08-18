import { useState, useEffect } from 'react'
import { resendVerification } from '../services/auth'
import { readDraft, writeDraft } from '../utils/draft'

const MAX_LENGTH = 15000
const WARN_LENGTH = 13500
// Mirrors MIN_WORD_COUNT in the scanner service, so we can warn before spending a request.
const MIN_WORDS = 40

function countWords(value) {
  return value.trim().split(/\s+/).filter(Boolean).length
}

function ScanForm({ onScan, isLoading, usage, usageUnavailable, user }) {
  const [resending, setResending] = useState(false)
  const [resendMsg, setResendMsg] = useState('')
  const [text, setText] = useState(readDraft)
  const [validationError, setValidationError] = useState('')

  // Persist the draft so it survives this form being unmounted — which Landing does as soon as a
  // result arrives, and which an expiring session does too.
  useEffect(() => { writeDraft(text) }, [text])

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
      setValidationError(`Text exceeds the maximum length of ${MAX_LENGTH.toLocaleString()} characters`)
      return
    }
    const words = countWords(text)
    if (words < MIN_WORDS) {
      setValidationError(
        `That's only ${words} word${words === 1 ? '' : 's'}. Paste the full posting — at least ${MIN_WORDS} words — so there's something to analyze.`
      )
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
      : 'text-ink-2'

  const isDisabled = !text.trim() || isLoading || isOverMax

  // Derived, not set on submit: the submit handler cannot run while the button is disabled, so
  // the old over-limit message was unreachable and the user just got a dead button.
  const overMaxMessage = isOverMax
    ? `That's ${charCount.toLocaleString()} characters — ${(charCount - MAX_LENGTH).toLocaleString()} over the ${MAX_LENGTH.toLocaleString()} limit. Trim it and try again.`
    : ''

  const wordCount = countWords(text)
  const counterText = isOverMax || charCount > 0
    ? `${charCount.toLocaleString()} / ${MAX_LENGTH.toLocaleString()} chars`
    : `0 / ${MAX_LENGTH.toLocaleString()} chars · ${MIN_WORDS} words minimum`
  // Surface the word minimum before it can be failed, not after.
  const showWordHint = charCount > 0 && !isOverMax && wordCount < MIN_WORDS

  return (
    <form onSubmit={handleSubmit} className="glass-scan w-full p-5">
      <div className="relative z-10 space-y-3">
        <div className="relative">
          <textarea
            value={text}
            onChange={handleTextChange}
            placeholder="Paste the full text of a job listing here..."
            spellCheck="false"
            style={{ minHeight: '150px', maxHeight: '400px' }}
            className="w-full bg-[rgba(15,23,42,0.6)] text-ink border border-[rgba(148,163,184,0.1)] rounded-[6px] px-3.5 py-3 resize-y font-body text-[14px] font-light leading-relaxed placeholder-ink-2 outline-none transition-[border-color,box-shadow] focus:border-[rgba(59,130,246,0.4)] focus:shadow-[0_0_0_1px_rgba(59,130,246,0.15),inset_0_0_20px_rgba(59,130,246,0.04)] shadow-[inset_0_2px_4px_rgba(0,0,0,0.4)]"
          />
        </div>

        {(validationError || overMaxMessage) && (
          <p className="text-scam text-sm">{validationError || overMaxMessage}</p>
        )}

        {/* Controls row */}
        <div className="flex items-center justify-between">
          <span className={`font-mono text-[11px] ${charCountColor}`}>
            {counterText}
            {showWordHint && (
              <span className="text-warn"> · {wordCount} of {MIN_WORDS} words minimum</span>
            )}
          </span>

          <button
            type="submit"
            disabled={isDisabled}
            className="font-display font-semibold text-[13px] tracking-[1.5px] uppercase text-white bg-signal-deep hover:bg-signal disabled:bg-raised disabled:text-ink-3 disabled:cursor-not-allowed rounded-[6px] px-8 py-3 transition-[background,box-shadow,opacity,transform] cursor-pointer active:scale-[0.98]"
            style={{ boxShadow: !isDisabled ? '0 4px 20px rgba(59, 130, 246, 0.4), 0 0 40px rgba(59, 130, 246, 0.15)' : 'none' }}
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

        {/* Usage indicator. When the count cannot be fetched, say so rather than showing
            nothing — an absent meter is indistinguishable from having no limit. */}
        {usageUnavailable && !usage && (
          <p className="text-center text-[11px] font-mono text-ink-3 pt-1">
            Daily scan count unavailable
          </p>
        )}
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
            <span className={usage.used >= usage.limit ? 'text-scam' : 'text-ink-2'}>
              {usage.used}/{usage.limit} today
            </span>
          </div>
        )}
      </div>
    </form>
  )
}

export default ScanForm

/**
 * The one thing that renders a failure.
 *
 * Extracted from Settings, where it already worked, so that every path which can fail produces
 * the same `{ type, title?, text }` object and this component draws it. That is what stops the
 * app growing a bespoke error UI per feature — and several paths had grown no UI at all, failing
 * in complete silence.
 *
 * The `{ type, text }` contract is unchanged from the Settings original; `title` and `onRetry`
 * are additions and both optional.
 */
const TONES = {
  success: 'bg-safe/10 border border-safe/20 text-safe',
  error: 'bg-scam/10 border border-scam/20 text-scam',
  warn: 'bg-warn/10 border border-warn/20 text-warn',
  info: 'bg-[rgba(228,232,237,0.06)] border border-edge text-ink-2',
}

export default function MessageBanner({ message, onRetry, retryLabel = 'Try again', className = '' }) {
  if (!message) return null

  // Unknown types fall back to the error styling, as the original did.
  const tone = TONES[message.type] || TONES.error

  return (
    <div
      role={message.type === 'error' || !message.type ? 'alert' : 'status'}
      className={`text-sm rounded-[6px] p-3 ${tone} ${className}`}
    >
      {message.title && <p className="font-medium mb-0.5">{message.title}</p>}
      <p>{message.text}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 text-[13px] underline underline-offset-2 hover:no-underline cursor-pointer"
        >
          {retryLabel}
        </button>
      )}
    </div>
  )
}

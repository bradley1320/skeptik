import { useState } from 'react'

const MAX_LENGTH = 50000
const WARN_LENGTH = 45000

function ScanForm({ onScan, isLoading }) {
  const [text, setText] = useState('')
  const [validationError, setValidationError] = useState('')

  const charCount = text.length
  const isOverWarn = charCount > WARN_LENGTH
  const isOverMax = charCount > MAX_LENGTH

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!text.trim()) {
      setValidationError('Please paste a job posting first')
      return
    }
    if (text.length > MAX_LENGTH) {
      setValidationError('Text exceeds maximum length of 50,000 characters')
      return
    }
    setValidationError('')
    onScan({ text: text.trim() })
  }

  const handleTextChange = (e) => {
    setText(e.target.value)
    if (validationError) setValidationError('')
  }

  const charCountColor = isOverMax
    ? 'text-red-400'
    : isOverWarn
      ? 'text-yellow-400'
      : 'text-slate-500'

  const isDisabled = !text.trim() || isLoading || isOverMax

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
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

      {validationError && (
        <p className="text-red-400 text-sm">{validationError}</p>
      )}

      <button
        type="submit"
        disabled={isDisabled}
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
        ) : (
          'Analyze Posting'
        )}
      </button>

      <p className="text-center text-slate-500 text-xs">
        Have a URL instead? Pro members can scan URLs directly.
      </p>
    </form>
  )
}

export default ScanForm

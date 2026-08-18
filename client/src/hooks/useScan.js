import { useState } from 'react'
import { scanText } from '../services/scanner'
import { describeError } from '../lib/errors'

export function useScan() {
  const [result, setResult] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  // A described error object, not a string. It used to be a union of one sentinel code and a raw
  // transport message in the same field, so Landing branched on the sentinel and rendered
  // everything else — "Network Error", 500s, an expired session — as bare text with no recovery.
  const [error, setError] = useState(null)
  // Kept so a retry re-sends what was scanned; the textarea may already have been unmounted.
  const [lastText, setLastText] = useState('')

  async function submitScan({ text }) {
    setIsLoading(true)
    setError(null)
    setLastText(text)

    try {
      const data = await scanText(text)
      setResult(data)
    } catch (err) {
      // The previous result is deliberately left alone: a failed scan should not also erase the
      // one the user was reading.
      setError(describeError(err, 'Failed to analyze posting'))
    } finally {
      setIsLoading(false)
    }
  }

  function retryScan() {
    if (lastText) submitScan({ text: lastText })
  }

  function resetScan() {
    setResult(null)
    setError(null)
  }

  return { result, isLoading, error, submitScan, retryScan, resetScan }
}

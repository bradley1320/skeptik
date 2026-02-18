import { useState } from 'react'
import { scanText, scanUrl } from '../services/scanner'

export function useScan() {
  const [result, setResult] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)

  async function submitScan({ text, url }) {
    setIsLoading(true)
    setError(null)
    setResult(null)

    try {
      const data = url ? await scanUrl(url) : await scanText(text)
      setResult(data)
    } catch (err) {
      if (err.errorCode === 'MONTHLY_LIMIT_REACHED') {
        setError('MONTHLY_LIMIT_REACHED')
      } else {
        setError(err.message || 'Failed to analyze posting')
      }
    } finally {
      setIsLoading(false)
    }
  }

  function resetScan() {
    setResult(null)
    setError(null)
  }

  return { result, isLoading, error, submitScan, resetScan }
}

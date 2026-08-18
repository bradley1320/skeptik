import { renderHook, act, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useScan } from './useScan'
import { scanText } from '../services/scanner'

vi.mock('../services/scanner', () => ({ scanText: vi.fn() }))

const result = { trustScore: 85, verdict: 'safe', flags: [], metadata: {} }

describe('useScan', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns a described error rather than a raw transport string', async () => {
    scanText.mockRejectedValue(Object.assign(new Error('Network Error'), { errorCode: 'UNKNOWN_ERROR' }))
    const { result: hook } = renderHook(() => useScan())

    await act(async () => { await hook.current.submitScan({ text: 'a posting' }) })

    expect(hook.current.error).toMatchObject({ retryable: true })
    expect(hook.current.error.title).toMatch(/could not reach/i)
  })

  it('marks the daily limit as not retryable', async () => {
    scanText.mockRejectedValue(
      Object.assign(new Error("You've used your 25 scans for today."), { errorCode: 'DAILY_LIMIT_REACHED', status: 429 })
    )
    const { result: hook } = renderHook(() => useScan())

    await act(async () => { await hook.current.submitScan({ text: 'a posting' }) })

    expect(hook.current.error.retryable).toBe(false)
  })

  // submitScan used to null the result before every attempt, so a failed scan also wiped the
  // result the user was reading.
  it('keeps the previous result when a later scan fails', async () => {
    scanText.mockResolvedValueOnce(result)
    const { result: hook } = renderHook(() => useScan())
    await act(async () => { await hook.current.submitScan({ text: 'first posting' }) })
    expect(hook.current.result).toEqual(result)

    scanText.mockRejectedValueOnce(Object.assign(new Error('nope'), { status: 500 }))
    await act(async () => { await hook.current.submitScan({ text: 'second posting' }) })

    expect(hook.current.error).toBeTruthy()
    expect(hook.current.result).toEqual(result)
  })

  it('retries the text that failed, which the form may no longer hold', async () => {
    scanText.mockRejectedValueOnce(Object.assign(new Error('nope'), { status: 500 }))
    const { result: hook } = renderHook(() => useScan())
    await act(async () => { await hook.current.submitScan({ text: 'the original posting' }) })

    scanText.mockResolvedValueOnce(result)
    await act(async () => { hook.current.retryScan() })

    await waitFor(() => expect(hook.current.result).toEqual(result))
    expect(scanText).toHaveBeenLastCalledWith('the original posting')
  })

  it('resetScan clears both the result and the error', async () => {
    scanText.mockResolvedValueOnce(result)
    const { result: hook } = renderHook(() => useScan())
    await act(async () => { await hook.current.submitScan({ text: 'a posting' }) })

    act(() => { hook.current.resetScan() })

    expect(hook.current.result).toBeNull()
    expect(hook.current.error).toBeNull()
  })
})

import { describe, it, expect } from 'vitest'
import { describeError } from './errors'

const err = (fields) => Object.assign(new Error(fields.message || 'boom'), fields)

describe('describeError', () => {
  it('passes the server wording through for a daily limit rather than restating the number', () => {
    const out = describeError(
      err({ errorCode: 'DAILY_LIMIT_REACHED', status: 429, message: "You've used your 25 scans for today. Limits reset at midnight UTC." })
    )
    expect(out.text).toContain('25 scans')
    expect(out.retryable).toBe(false)
  })

  it('explains an expired session and says the pasted text survived', () => {
    const out = describeError(err({ errorCode: 'SESSION_EXPIRED', status: 401 }))
    expect(out.title).toMatch(/signed out/i)
    expect(out.text).toMatch(/still here/i)
    expect(out.retryable).toBe(false)
  })

  it('points an unverified user at their inbox', () => {
    const out = describeError(err({ errorCode: 'EMAIL_NOT_VERIFIED', status: 403 }))
    expect(out.text).toMatch(/link we sent/i)
    expect(out.retryable).toBe(false)
  })

  // A dropped connection has no response, so it used to surface axios's bare "Network Error".
  it('turns a request that never arrived into something actionable', () => {
    const out = describeError(err({ errorCode: 'UNKNOWN_ERROR', message: 'Network Error' }))
    expect(out.title).toMatch(/could not reach/i)
    expect(out.text).toMatch(/connection/i)
    expect(out.retryable).toBe(true)
  })

  it('owns a server error rather than blaming the user', () => {
    const out = describeError(err({ errorCode: 'UNKNOWN_ERROR', status: 503 }))
    expect(out.title).toMatch(/our end|had a problem/i)
    expect(out.retryable).toBe(true)
  })

  it('passes a validation message through, since those are already written for a person', () => {
    const out = describeError(err({ errorCode: 'VALIDATION_ERROR', status: 400, message: 'Text is too long' }))
    expect(out.text).toBe('Text is too long')
    expect(out.retryable).toBe(true)
  })

  it('falls back when there is nothing useful to say', () => {
    const out = describeError({ status: 400 }, 'Export failed. Please retry.')
    expect(out.text).toBe('Export failed. Please retry.')
  })

  it('always returns a type MessageBanner can render', () => {
    for (const code of ['DAILY_LIMIT_REACHED', 'SESSION_EXPIRED', 'RATE_LIMITED', 'UNKNOWN_ERROR']) {
      expect(['error', 'warn', 'info', 'success']).toContain(
        describeError(err({ errorCode: code, status: 400 })).type
      )
    }
  })
})

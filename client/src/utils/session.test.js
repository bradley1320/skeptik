import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  getSessionHint,
  markSessionActive,
  clearSessionHint,
  SESSION_UNKNOWN,
  SESSION_ACTIVE,
  SESSION_NONE,
} from './session'

describe('session hint', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The load-bearing case. If an absent key ever reads as "no session", the first deploy signs
  // out every logged-in user, because none of them have the key yet.
  it('reports unknown when nothing has been stored', () => {
    expect(getSessionHint()).toBe(SESSION_UNKNOWN)
  })

  it('reports active after a token is issued', () => {
    markSessionActive()
    expect(getSessionHint()).toBe(SESSION_ACTIVE)
  })

  it('reports none after a logout or failed refresh', () => {
    markSessionActive()
    clearSessionHint()
    expect(getSessionHint()).toBe(SESSION_NONE)
  })

  it('writes none rather than removing the key, so it stays distinct from unknown', () => {
    clearSessionHint()
    expect(window.localStorage.getItem('skeptik.session')).toBe(SESSION_NONE)
  })

  it('treats an unrecognised stored value as unknown', () => {
    window.localStorage.setItem('skeptik.session', 'something-else')
    expect(getSessionHint()).toBe(SESSION_UNKNOWN)
  })

  // Safari with cookies blocked, and partitioned contexts, throw on access rather than returning
  // null. Falling back to unknown means we still attempt the refresh — wasteful, never wrong.
  it('falls back to unknown when storage throws on read', () => {
    vi.spyOn(window.localStorage.__proto__, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(getSessionHint()).toBe(SESSION_UNKNOWN)
  })

  it('does not propagate a throwing write', () => {
    vi.spyOn(window.localStorage.__proto__, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => markSessionActive()).not.toThrow()
    expect(() => clearSessionHint()).not.toThrow()
  })
})

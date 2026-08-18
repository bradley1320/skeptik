import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  reloadOnceForStaleChunk,
  clearStaleChunkFlag,
  installPreloadErrorHandler,
} from './staleChunk'

const KEY = 'skeptik.stale-chunk-reloaded'

let reload

beforeEach(() => {
  window.sessionStorage.clear()
  reload = vi.fn()
  // jsdom's location.reload is not writable; replace the whole object.
  delete window.location
  window.location = { reload, href: 'https://www.skeptik.app/' }
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('recovering from a deploy during an open session', () => {
  it('reloads the first time a chunk fails to load', () => {
    expect(reloadOnceForStaleChunk()).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(window.sessionStorage.getItem(KEY)).toBe('1')
  })

  // The property that matters most: a chunk missing for some other reason must not put the
  // browser in a reload loop.
  it('refuses to reload a second time', () => {
    reloadOnceForStaleChunk()
    reload.mockClear()

    expect(reloadOnceForStaleChunk()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('can recover again after a successful load clears the flag', () => {
    reloadOnceForStaleChunk()
    clearStaleChunkFlag()
    reload.mockClear()

    expect(reloadOnceForStaleChunk()).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  // Without storage we cannot prove a reload would terminate, so we must not start one.
  it('does not reload when it cannot record the attempt', () => {
    vi.spyOn(window.sessionStorage.__proto__, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    expect(reloadOnceForStaleChunk()).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('vite:preloadError', () => {
  it('reloads and suppresses the error', () => {
    installPreloadErrorHandler()
    const event = new Event('vite:preloadError', { cancelable: true })
    const prevented = vi.spyOn(event, 'preventDefault')

    window.dispatchEvent(event)

    expect(reload).toHaveBeenCalledTimes(1)
    expect(prevented).toHaveBeenCalled()
  })

  it('lets the error through once it has already reloaded once', () => {
    window.sessionStorage.setItem(KEY, '1')
    installPreloadErrorHandler()
    const event = new Event('vite:preloadError', { cancelable: true })
    const prevented = vi.spyOn(event, 'preventDefault')

    window.dispatchEvent(event)

    expect(reload).not.toHaveBeenCalled()
    expect(prevented).not.toHaveBeenCalled()
  })
})

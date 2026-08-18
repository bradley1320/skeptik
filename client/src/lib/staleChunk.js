/**
 * Recovering from a deploy that happened while someone had the app open.
 *
 * Every route is lazily imported, and Vite gives each chunk a content-hashed filename. A browser
 * holding the `index.html` from before a deploy still asks for the *old* filenames, which the new
 * deployment no longer serves — so the import rejects and the error boundary shows "something
 * went wrong" for what is really just "the app updated a minute ago".
 *
 * It is not a rare case. It happens to every open tab on every deploy, which is exactly the
 * traffic pattern of launch day: ship a fix while people are on the site, break the page for all
 * of them until they think to hard-refresh.
 *
 * The fix is to reload once, which fetches a fresh index.html — Vercel serves that with
 * `Cache-Control: no-cache`, so the reload genuinely picks up the new asset names rather than
 * replaying the same stale document.
 *
 * The flag is what keeps this safe. Reloading unconditionally on a failed import would spin
 * forever if a chunk were missing for any other reason, so a second consecutive failure is
 * allowed to reach the error boundary. It is cleared on the first successful import, so a later
 * deploy in the same session can recover the same way.
 */
const RELOADED_KEY = 'skeptik.stale-chunk-reloaded'

function alreadyTried() {
  try {
    return window.sessionStorage.getItem(RELOADED_KEY) === '1'
  } catch {
    // Storage blocked. Treat it as "already tried" — without somewhere to record the attempt we
    // cannot guarantee termination, and a reload loop is far worse than one error screen.
    return true
  }
}

function markTried() {
  try {
    window.sessionStorage.setItem(RELOADED_KEY, '1')
  } catch {
    /* Handled by alreadyTried returning true. */
  }
}

export function clearStaleChunkFlag() {
  try {
    window.sessionStorage.removeItem(RELOADED_KEY)
  } catch {
    /* Nothing to clear. */
  }
}

/**
 * @returns {boolean} true if a reload was triggered and the caller should stop what it is doing
 */
export function reloadOnceForStaleChunk() {
  if (alreadyTried()) return false
  markTried()
  window.location.reload()
  return true
}

/**
 * Vite fires this when a modulepreload for a chunk fails, which is the same situation reaching us
 * by a different path. Called from main.jsx.
 */
export function installPreloadErrorHandler() {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadOnceForStaleChunk()) {
      // Stop Vite rethrowing it: the reload is already in flight and the error is not actionable.
      event.preventDefault()
    }
  })
}

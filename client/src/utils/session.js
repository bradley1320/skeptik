/**
 * A hint about whether this browser has ever held a session.
 *
 * The refresh token lives in an httpOnly cookie, so JavaScript cannot see it. Without a hint the
 * app cannot tell a first-time visitor from a returning one, and so it called POST /auth/refresh
 * on every page load just to find out — which spent one of that IP's auth rate-limit attempts
 * each time and could lock a visitor out of signing up before they ever tried.
 *
 * This is deliberately tri-state, not a boolean:
 *
 *   'unknown'  no key, or storage is unreadable  → attempt the refresh (the original behaviour)
 *   'active'   we saw a token issued             → attempt the refresh
 *   'none'     we saw a refresh fail, or logout  → skip the refresh
 *
 * Only 'none' skips a network call, and 'none' is only ever written after an observed negative.
 * We never skip on a guess. Collapsing this to a boolean — treating a missing key as "no session"
 * — would sign out every logged-in user the moment it shipped, because nobody has the key yet.
 *
 * The value carries no authority. Setting it by hand grants nothing: the server still decides,
 * against the cookie. Which is also why NOTHING SENSITIVE MAY BE STORED HERE — no email, no
 * token, no user id. On a shared machine this must stay less revealing than the cookie already is.
 */

const KEY = 'skeptik.session'

export const SESSION_UNKNOWN = 'unknown'
export const SESSION_ACTIVE = 'active'
export const SESSION_NONE = 'none'

export function getSessionHint() {
  // Safari with cookies blocked, and partitioned or sandboxed contexts, throw on access rather
  // than returning null. Falling back to 'unknown' degrades to the original behaviour — one
  // refresh per load — which is wasteful but never wrong.
  try {
    const value = window.localStorage.getItem(KEY)
    return value === SESSION_ACTIVE || value === SESSION_NONE ? value : SESSION_UNKNOWN
  } catch {
    return SESSION_UNKNOWN
  }
}

export function markSessionActive() {
  try {
    window.localStorage.setItem(KEY, SESSION_ACTIVE)
  } catch {
    /* Storage unavailable — the app works without the hint, just less efficiently. */
  }
}

// Writes 'none' rather than removing the key: "we know there is no session" and "we have no idea"
// must stay distinguishable, or the next load pays for a refresh that is certain to fail.
export function clearSessionHint() {
  try {
    window.localStorage.setItem(KEY, SESSION_NONE)
  } catch {
    /* As above. */
  }
}

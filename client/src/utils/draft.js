/**
 * The unsent posting, kept so it survives the four ways it used to be lost.
 *
 * The textarea's value lived only in component state, and Landing unmounts the form as soon as a
 * result exists. So the pasted posting was destroyed by "Scan another", by a session expiring
 * mid-scan, and by following the login link — and someone who no longer had it on their clipboard
 * could not get it back.
 *
 * Session storage, not local: it is gone when the tab closes. Cleared explicitly on sign-out too,
 * so a shared machine does not hold the previous person's posting. Disclosed in the privacy
 * policy, because it is the user's text held on their device by our choice.
 */
const DRAFT_KEY = 'skeptik.draft'

export function readDraft() {
  try {
    return window.sessionStorage.getItem(DRAFT_KEY) || ''
  } catch {
    // Safari private mode and blocked storage throw on access. The draft is a convenience.
    return ''
  }
}

export function writeDraft(text) {
  try {
    if (text) window.sessionStorage.setItem(DRAFT_KEY, text)
    else window.sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    /* As above. */
  }
}

export function clearDraft() {
  writeDraft('')
}

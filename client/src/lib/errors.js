/**
 * Turns a rejected request into something a person can act on.
 *
 * services/api.js already normalises every rejection to `{ message, errorCode, status }` and
 * synthesizes SESSION_EXPIRED when a silent refresh fails. This maps that onto the shape
 * MessageBanner renders, so a failure is never shown as a bare transport string — "Network Error"
 * told the user nothing and offered them nothing to do about it.
 *
 * `retryable` says whether trying the same thing again could plausibly work. Being out of scans
 * for the day is not retryable; a dropped connection is.
 */
export function describeError(err, fallbackText = 'Something went wrong. Please try again.') {
  const code = err?.errorCode
  const status = err?.status

  switch (code) {
    case 'DAILY_LIMIT_REACHED':
      return {
        type: 'warn',
        title: "That's your scans for today",
        // The server's message already carries the number and the reset time; repeating it here
        // would be a third place to keep in step with the limit.
        text: err.message,
        retryable: false,
      }
    case 'SESSION_EXPIRED':
      return {
        type: 'warn',
        title: 'You were signed out',
        text: 'Log back in to keep scanning — what you pasted is still here.',
        retryable: false,
      }
    case 'EMAIL_NOT_VERIFIED':
      return {
        type: 'warn',
        title: 'Verify your email first',
        text: 'Use the link we sent you, then come back and run the scan.',
        retryable: false,
      }
    case 'TOO_MANY_REQUESTS':
    case 'RATE_LIMITED':
      return {
        type: 'warn',
        title: 'Too fast',
        text: err.message || 'Wait a moment and try again.',
        retryable: true,
      }
    default:
      break
  }

  // No status at all means the request never reached the server.
  if (status === undefined || status === null) {
    return {
      type: 'error',
      title: 'Could not reach Skeptik',
      text: 'Check your connection and try again.',
      retryable: true,
    }
  }

  if (status >= 500) {
    return {
      type: 'error',
      title: 'Skeptik had a problem',
      text: 'This is on our end. Try again in a moment.',
      retryable: true,
    }
  }

  // Remaining 4xx responses carry a message written for a person — pass it through.
  return {
    type: 'error',
    text: err?.message || fallbackText,
    retryable: true,
  }
}

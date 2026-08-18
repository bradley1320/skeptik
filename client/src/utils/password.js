/**
 * The password rules, mirrored from the server.
 *
 * The server enforces five rules and reports them one at a time, so a form that only checks
 * length made the user discover the rest across four rejected submissions — each one spending an
 * auth rate-limit attempt they would later need in order to log in. Checking all five here means
 * a password the server would reject never becomes a request.
 *
 * KEEP IN SYNC WITH server/src/modules/auth/auth.controller.js (register and resetPassword).
 * The special-character class must match the server's character for character, INCLUDING WHAT IT
 * OMITS — backtick, tilde and space are not special there. A class even slightly wider than the
 * server's would show every rule satisfied and then take a 400, which is the bug this file
 * exists to prevent. `password.test.js` and the matching server test pin both ends with
 * `Password1~` (rejected) and `Password1!` (accepted); if you change one side, change the other.
 */

// Same set as the server, written without the escapes a JS character class does not require.
const SPECIAL = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/

export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'upper', label: 'One uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { id: 'lower', label: 'One lowercase letter', test: (p) => /[a-z]/.test(p) },
  { id: 'number', label: 'One number', test: (p) => /\d/.test(p) },
  { id: 'special', label: 'One special character', test: (p) => SPECIAL.test(p) },
]

export function unmetPasswordRules(password) {
  const value = typeof password === 'string' ? password : ''
  return PASSWORD_RULES.filter((rule) => !rule.test(value))
}

export function isPasswordValid(password) {
  return unmetPasswordRules(password).length === 0
}

import { describe, it, expect } from 'vitest'
import { PASSWORD_RULES, unmetPasswordRules, isPasswordValid } from './password'

const idsOf = (password) => unmetPasswordRules(password).map((r) => r.id)

describe('password rules', () => {
  it('exposes all five server rules', () => {
    expect(PASSWORD_RULES.map((r) => r.id)).toEqual([
      'length',
      'upper',
      'lower',
      'number',
      'special',
    ])
  })

  it('reports every unmet rule at once, not one at a time', () => {
    // The whole point: the server would report these across four separate rejections.
    expect(idsOf('password')).toEqual(['upper', 'number', 'special'])
  })

  it.each([
    ['Pw1!', ['length']],
    ['password1!', ['upper']],
    ['PASSWORD1!', ['lower']],
    ['Password!', ['number']],
    ['Password123', ['special']],
  ])('%s is missing exactly %s', (password, missing) => {
    expect(idsOf(password)).toEqual(missing)
  })

  it('accepts a password meeting all five', () => {
    expect(isPasswordValid('Password1!')).toBe(true)
    expect(unmetPasswordRules('Password1!')).toEqual([])
  })

  it('treats a non-string as empty rather than throwing', () => {
    expect(idsOf(undefined)).toEqual(['length', 'upper', 'lower', 'number', 'special'])
    expect(isPasswordValid(null)).toBe(false)
  })

  // Twin of the server test in auth.test.js. These characters are outside the server's class, so
  // they must be outside ours — a wider class here would show all five requirements met and then
  // take a 400 from the server, which is precisely the bug this module exists to prevent.
  it.each(['Password1~', 'Password1`', 'Password1 '])(
    'does not accept %j as containing a special character',
    (password) => {
      expect(idsOf(password)).toEqual(['special'])
    }
  )
})

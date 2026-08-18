import { PASSWORD_RULES } from '../utils/password'

/**
 * The password requirements, shown before the user can fail them.
 *
 * Always rendered rather than revealed on error: the whole point is that the rules are readable
 * before the first keystroke. Unmet rules only turn red once a submission has been attempted, so
 * an empty field does not greet a new user with five errors.
 *
 * Deliberately not an aria-live region — it would announce on every keystroke. The form's error
 * banner is the announced element; this list is referenced by the input via aria-describedby.
 */
export default function PasswordRules({ password = '', showErrors = false, id }) {
  return (
    <ul id={id} className="mt-2 space-y-1">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password)
        const tone = met ? 'text-safe' : showErrors ? 'text-scam' : 'text-ink-3'
        return (
          <li key={rule.id} className={`flex items-center gap-1.5 text-[12px] ${tone}`}>
            <span aria-hidden="true" className="font-mono">
              {met ? '✓' : '·'}
            </span>
            <span>{rule.label}</span>
          </li>
        )
      })}
    </ul>
  )
}

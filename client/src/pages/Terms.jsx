import { useEffect } from 'react'
import { Link } from 'react-router-dom'

export default function Terms() {
  useEffect(() => { document.title = 'Terms of service — Skeptik' }, [])
  return (
    <div className="py-16">
      <div className="max-w-[620px] mx-auto px-6">
        <h1 className="font-display text-2xl font-bold text-ink mb-2">Terms of Service</h1>
        <p className="text-ink-3 text-sm mb-10">Last updated: February 18, 2026</p>

        <div className="space-y-8 text-ink-2 leading-relaxed text-sm">
          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">1. Acceptance of Terms</h2>
            <p>
              By accessing or using Skeptik ("the Service"), you agree to be bound by these Terms of Service.
              If you do not agree to these terms, do not use the Service.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">2. Description of Service</h2>
            <p>
              Skeptik is a job posting analysis tool that uses pattern-based heuristics to identify potential
              red flags in job listings. The Service provides trust scores, verdicts, and flag breakdowns to
              help users make more informed decisions about job postings.
            </p>
          </section>

          <section className="glass p-5" style={{ borderColor: 'rgba(251,191,36,0.2)' }}>
            <div className="relative z-10">
              <h2 className="text-lg font-semibold text-warn mb-3">3. Disclaimer — Not a Guarantee</h2>
              <p className="mb-3">
                <strong className="text-ink">Skeptik is an educational and advisory tool only.</strong> The
                analysis results, trust scores, and verdicts provided by this Service are not guarantees of
                legitimacy or fraud. They are based on pattern recognition and heuristic analysis, which may
                produce false positives or false negatives.
              </p>
              <p className="mb-3">
                <strong className="text-ink">You are always the final decision-maker.</strong> Skeptik is
                designed to educate and assist you in identifying potential scam indicators, but it does not
                replace your own judgment, due diligence, or professional advice.
              </p>
              <p>
                We strongly recommend that you independently verify any job opportunity before sharing personal
                information, making payments, or accepting offers — regardless of the score or verdict provided
                by Skeptik.
              </p>
            </div>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">4. User Accounts</h2>
            <p className="mb-3">
              You may use Skeptik without an account (subject to free tier limits). To access additional features,
              you must create an account with a valid email address. You are responsible for maintaining the
              security of your account credentials.
            </p>
            <p>
              You may delete your account at any time from the Settings page. Account deletion is permanent
              and removes all associated data.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">5. Subscriptions and Payments</h2>
            <p className="mb-3">
              Skeptik offers a free tier and a paid Pro subscription. Pro subscriptions are billed monthly
              through Stripe. By subscribing, you authorize recurring monthly charges until you cancel.
            </p>
            <p className="mb-3">
              You may cancel your subscription at any time. Cancellation takes effect at the end of your
              current billing period — you will retain Pro access until then.
            </p>
            <p>
              Refunds are handled on a case-by-case basis. Contact us at{' '}
              <a href="mailto:support@skeptik.app" className="text-signal hover:text-signal-hover">
                support@skeptik.app
              </a>{' '}
              for refund requests.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">6. Acceptable Use</h2>
            <p>You agree not to:</p>
            <ul className="list-disc list-inside space-y-2 mt-3">
              <li>Use the Service for any illegal purpose</li>
              <li>Attempt to reverse-engineer, scrape, or extract the analysis logic</li>
              <li>Abuse rate limits or attempt to circumvent usage restrictions</li>
              <li>Submit content that is harmful, abusive, or violates third-party rights</li>
              <li>Use automated tools to make bulk requests beyond normal usage patterns</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">7. Shared Scan Results</h2>
            <p>
              Pro users may generate shareable links for scan results. Shared links are publicly accessible
              to anyone with the link. You are responsible for the content you share. You may revoke a
              shared link at any time.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">8. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by law, Skeptik and its operators shall not be liable for any
              indirect, incidental, special, consequential, or punitive damages, or any loss of profits or
              revenue, whether incurred directly or indirectly, or any loss of data, use, goodwill, or other
              intangible losses resulting from:
            </p>
            <ul className="list-disc list-inside space-y-2 mt-3">
              <li>Your use of or reliance on the Service or its analysis results</li>
              <li>Any job posting that was incorrectly classified as safe or as a scam</li>
              <li>Unauthorized access to or alteration of your account or data</li>
              <li>Any interruption or cessation of the Service</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">9. Intellectual Property</h2>
            <p>
              The Service, its original content, features, and functionality are owned by Skeptik. You retain
              ownership of any content you submit for analysis. By submitting content, you grant us a limited
              license to process it for the purpose of providing the analysis service.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">10. Termination</h2>
            <p>
              We reserve the right to suspend or terminate your access to the Service at any time, with or
              without cause, with or without notice. Upon termination, your right to use the Service ceases
              immediately.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">11. Changes to Terms</h2>
            <p>
              We may modify these Terms at any time. We will notify registered users of material changes
              via email. Your continued use of the Service after changes take effect constitutes acceptance
              of the new terms.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">12. Contact</h2>
            <p>
              If you have questions about these Terms, contact us at{' '}
              <a href="mailto:support@skeptik.app" className="text-signal hover:text-signal-hover">
                support@skeptik.app
              </a>.
            </p>
          </section>
        </div>

        <div className="mt-12 pt-8 border-t border-edge text-center">
          <Link to="/" className="text-signal hover:text-signal-hover text-sm">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  )
}

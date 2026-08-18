import { useEffect } from 'react'
import { Link } from 'react-router-dom'

export default function Privacy() {
  useEffect(() => { document.title = 'Privacy policy — Skeptik' }, [])
  return (
    <div className="py-16">
      <div className="max-w-[620px] mx-auto px-6">
        <h1 className="font-display text-2xl font-bold text-ink mb-2">Privacy Policy</h1>
        <p className="text-ink-3 text-sm mb-10">Last updated: August 17, 2026</p>

        <div className="space-y-8 text-ink-2 leading-relaxed text-sm">
          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">1. Introduction</h2>
            <p>
              Skeptik ("we", "us", "our") operates the skeptik.app website and service. This Privacy Policy
              explains how we collect, use, and protect your personal information when you use our job posting
              analysis service.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">2. Information We Collect</h2>
            <p className="mb-3"><strong className="text-ink">Account Information:</strong> When you create an account, we collect your email address and a hashed version of your password. If you sign up with Google, we receive your email address from Google. We never store your password in plain text.</p>
            <p className="mb-3"><strong className="text-ink">Scan Data:</strong> When you submit a job posting for analysis, we store the text content and the analysis results (trust score, verdict, flags).</p>
            <p><strong className="text-ink">Usage Data:</strong> We collect basic usage information such as scan counts and account activity to enforce rate limits and provide analytics features.</p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">3. How We Use Your Information</h2>
            <ul className="list-disc list-inside space-y-2">
              <li>To provide and maintain the job posting analysis service</li>
              <li>To manage your account</li>
              <li>To send transactional emails (email verification and password reset)</li>
              <li>To enforce usage limits and prevent abuse</li>
              <li>To improve the accuracy and quality of our analysis</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">4. Data Sharing</h2>
            <p>
              We do not sell your personal information. We share data only with the following third-party services
              that are necessary to operate Skeptik:
            </p>
            <ul className="list-disc list-inside space-y-2 mt-3">
              <li><strong className="text-ink">Resend</strong> — transactional email delivery</li>
              <li><strong className="text-ink">Google</strong> — OAuth authentication (if you choose Google sign-in)</li>
              <li><strong className="text-ink">Railway</strong> — server hosting and database</li>
              <li><strong className="text-ink">Vercel</strong> — website hosting and content delivery</li>
              <li><strong className="text-ink">Sentry</strong> — error monitoring. Sentry is not configured to transmit personal identifiers.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">5. Cookies and Browser Storage</h2>
            <p>
              We use an HTTP-only cookie to store your session refresh token. It lasts 7 days, is essential for
              keeping you logged in, and cannot be disabled. If you enable two-factor authentication and choose
              &quot;remember this device&quot;, we set a second HTTP-only cookie holding a random device token for 30 days,
              so you are not asked for a code every time. It stays set when you log out, so the device is still
              recognised next time; you can revoke it from Settings. We do not use tracking cookies or third-party
              advertising cookies.
            </p>
            <p className="mt-3">
              If you paste a job posting but do not submit it, we keep that text in your browser&apos;s
              session storage so it is not lost if you navigate away or your session expires. It never
              leaves your device by this route, is cleared when you close the tab or sign out, and is
              separate from the scans you choose to run, which are stored as described above.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">6. Data Security</h2>
            <p>
              We implement industry-standard security measures including password hashing (bcrypt), encrypted
              connections (HTTPS), token-based authentication (JWT), and optional two-factor authentication (TOTP).
              Session tokens are rotated on each use and can be revoked individually.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">7. Data Retention</h2>
            <p>
              Your scan history is retained for as long as your account is active. When you delete your account,
              all associated data (profile, scans, sessions) is permanently deleted.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">8. Your Rights</h2>
            <p>You have the right to:</p>
            <ul className="list-disc list-inside space-y-2 mt-3">
              <li>Access your personal data through your account settings</li>
              <li>Export your scan history</li>
              <li>Delete your account and all associated data at any time</li>
              <li>Ask us any question about your data at support@skeptik.app</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">9. Children's Privacy</h2>
            <p>
              Skeptik is not intended for use by anyone under the age of 16. We do not knowingly collect
              personal information from children.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">10. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time. Significant changes will be posted here with a
              new &quot;last updated&quot; date. Continued use of the service after changes constitutes acceptance of the
              updated policy.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-ink mb-3">11. Contact</h2>
            <p>
              If you have questions about this Privacy Policy, contact us at{' '}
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

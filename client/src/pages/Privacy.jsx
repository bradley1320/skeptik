import { Link } from 'react-router-dom'

export default function Privacy() {
  return (
    <div className="min-h-screen text-white py-16">
      <div className="max-w-3xl mx-auto px-4">
        <h1 className="text-3xl font-bold mb-2">Privacy Policy</h1>
        <p className="text-slate-400 text-sm mb-10">Last updated: February 18, 2026</p>

        <div className="space-y-8 text-slate-300 leading-relaxed">
          <section>
            <h2 className="text-xl font-semibold text-white mb-3">1. Introduction</h2>
            <p>
              Skeptik ("we", "us", "our") operates the skeptik.app website and service. This Privacy Policy
              explains how we collect, use, and protect your personal information when you use our job posting
              analysis service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">2. Information We Collect</h2>
            <p className="mb-3"><strong className="text-white">Account Information:</strong> When you create an account, we collect your email address and a hashed version of your password. If you sign up with Google, we receive your email address from Google. We never store your password in plain text.</p>
            <p className="mb-3"><strong className="text-white">Scan Data:</strong> When you submit a job posting for analysis, we store the text content and the analysis results (trust score, verdict, flags). For URL scans, we temporarily fetch and process the page content.</p>
            <p className="mb-3"><strong className="text-white">Payment Information:</strong> Payments are processed by Stripe. We do not store your credit card details. We store your Stripe customer ID to manage your subscription.</p>
            <p><strong className="text-white">Usage Data:</strong> We collect basic usage information such as scan counts and account activity to enforce rate limits and provide analytics features.</p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">3. How We Use Your Information</h2>
            <ul className="list-disc list-inside space-y-2">
              <li>To provide and maintain the job posting analysis service</li>
              <li>To manage your account and subscription</li>
              <li>To send transactional emails (verification, password reset, subscription updates, scam alerts)</li>
              <li>To enforce usage limits and prevent abuse</li>
              <li>To improve the accuracy and quality of our analysis</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">4. Data Sharing</h2>
            <p>
              We do not sell your personal information. We share data only with the following third-party services
              that are necessary to operate Skeptik:
            </p>
            <ul className="list-disc list-inside space-y-2 mt-3">
              <li><strong className="text-white">Stripe</strong> — payment processing</li>
              <li><strong className="text-white">Resend</strong> — transactional email delivery</li>
              <li><strong className="text-white">Google</strong> — OAuth authentication (if you choose Google sign-in)</li>
              <li><strong className="text-white">Railway</strong> — server hosting and database</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">5. Cookies</h2>
            <p>
              We use an HTTP-only cookie to store your session refresh token. This cookie is essential for keeping
              you logged in and cannot be disabled. We do not use tracking cookies or third-party advertising cookies.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">6. Data Security</h2>
            <p>
              We implement industry-standard security measures including password hashing (bcrypt), encrypted
              connections (HTTPS), token-based authentication (JWT), and optional two-factor authentication (TOTP).
              Session tokens are rotated on each use and can be revoked individually.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">7. Data Retention</h2>
            <p>
              Your scan history is retained for as long as your account is active. When you delete your account,
              all associated data (profile, scans, sessions, subscription) is permanently deleted.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">8. Your Rights</h2>
            <p>You have the right to:</p>
            <ul className="list-disc list-inside space-y-2 mt-3">
              <li>Access your personal data through your account settings</li>
              <li>Export your scan history (CSV export available for Pro users)</li>
              <li>Delete your account and all associated data at any time</li>
              <li>Opt out of non-essential email notifications</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">9. Children's Privacy</h2>
            <p>
              Skeptik is not intended for use by anyone under the age of 16. We do not knowingly collect
              personal information from children.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">10. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time. We will notify registered users of significant
              changes via email. Continued use of the service after changes constitutes acceptance of the updated policy.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-white mb-3">11. Contact</h2>
            <p>
              If you have questions about this Privacy Policy, contact us at{' '}
              <a href="mailto:support@skeptik.app" className="text-emerald-400 hover:text-emerald-300">
                support@skeptik.app
              </a>.
            </p>
          </section>
        </div>

        <div className="mt-12 pt-8 border-t border-slate-700/50 text-center">
          <Link to="/" className="text-emerald-400 hover:text-emerald-300 text-sm">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  )
}

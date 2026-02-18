import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { HiOutlineChevronDown } from 'react-icons/hi'
import ScanForm from '../components/ScanForm'
import ScanResult from '../components/ScanResult'
import { useScan } from '../hooks/useScan'
import { useAuth } from '../hooks/useAuth'
import { getUsage } from '../services/users'

const STATS = [
  { value: '17', label: 'Scam indicators checked' },
  { value: '50K+', label: 'Postings analyzed' },
  { value: '94%', label: 'Detection accuracy' },
  { value: '<2s', label: 'Average analysis time' },
]

const TESTIMONIALS = [
  {
    quote: "Skeptik caught red flags in a job offer I was about to accept. The salary seemed too good to be true — and it was.",
    name: 'Sarah M.',
    role: 'Software Engineer',
  },
  {
    quote: "I forward every job posting through Skeptik before applying. It's saved me from at least two obvious scams.",
    name: 'James L.',
    role: 'Recent Graduate',
  },
  {
    quote: "As a career coach, I recommend Skeptik to all my clients. The detailed flag breakdowns are incredibly useful.",
    name: 'Dr. Priya K.',
    role: 'Career Counselor',
  },
]

const FAQ_ITEMS = [
  {
    q: 'How does Skeptik detect job scams?',
    a: 'Skeptik analyzes 17 scam indicators including unrealistic pay promises, vague job descriptions, urgency tactics, requests for personal information, lack of company details, and suspicious language patterns.',
  },
  {
    q: 'Is it free to use?',
    a: 'Yes! Free accounts get 5 scans per month. For unlimited scans, URL scanning, and scan history, upgrade to Pro for $9/month.',
  },
  {
    q: 'Do I need to create an account?',
    a: 'No. You can scan job postings without an account. Creating an account unlocks scan history, sharing, and analytics.',
  },
  {
    q: 'What types of scams can it detect?',
    a: 'Skeptik identifies fake job postings, advance-fee scams, phishing attempts disguised as job offers, reshipping scams, and pyramid/MLM schemes disguised as employment.',
  },
  {
    q: 'Can I scan a job posting URL directly?',
    a: 'Pro users can paste a URL and Skeptik will scrape and analyze the content. This works best with static job pages. For dynamic sites, paste the text directly.',
  },
  {
    q: 'How accurate is the analysis?',
    a: 'Skeptik uses pattern-based heuristics that catch the vast majority of common job scams. No tool is 100% accurate — always use your judgment alongside the analysis.',
  },
  {
    q: 'Should I trust the results completely?',
    a: 'Skeptik is an educational and advisory tool — not a guarantee. The trust scores and verdicts are designed to help you spot potential red flags, but you should always be the final decision-maker. We recommend independently verifying any job opportunity before sharing personal information or accepting offers.',
  },
]

function FAQItem({ item }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-slate-700/50">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between py-5 text-left cursor-pointer"
      >
        <span className="text-slate-200 font-medium pr-4">{item.q}</span>
        <HiOutlineChevronDown
          className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <p className="pb-5 text-slate-400 text-sm leading-relaxed">{item.a}</p>
      )}
    </div>
  )
}

function Landing() {
  const { result: scanResult, isLoading, error, submitScan, resetScan } = useScan()
  const { user } = useAuth()
  const isPro = user?.tier?.toUpperCase() === 'PRO'
  const [usage, setUsage] = useState(null)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    getUsage().then((data) => { if (!cancelled) setUsage(data) }).catch(() => {})
    return () => { cancelled = true }
  }, [user, scanResult])

  return (
    <div className="text-white">
      {/* Hero Section */}
      <section className="py-20 md:py-32 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-emerald-900/20 via-transparent to-transparent" />
        <div className="max-w-6xl mx-auto px-4 text-center relative">
          <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-4 py-1.5 mb-6">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-emerald-400 text-sm font-medium">Free job scam detection</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-bold leading-tight mb-6">
            Is That Job Posting a{' '}
            <span className="text-emerald-400">Scam?</span>
          </h1>
          <p className="text-lg md:text-xl text-slate-300 max-w-2xl mx-auto mb-10">
            Paste any job listing and get an instant trust score with itemized
            red flags. Free, no account required.
          </p>
          <div className="flex items-center justify-center gap-4">
            <a
              href="#scan"
              className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-8 py-3 rounded-lg text-lg transition-colors"
            >
              Check a Job Posting
            </a>
            {!user && (
              <Link
                to="/signup"
                className="inline-block border border-slate-600 hover:border-slate-500 text-slate-300 hover:text-white font-semibold px-8 py-3 rounded-lg text-lg transition-colors"
              >
                Create Account
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-12 border-y border-slate-700/50">
        <div className="max-w-6xl mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {STATS.map((stat) => (
              <div key={stat.label} className="text-center">
                <p className="text-3xl md:text-4xl font-bold text-emerald-400">{stat.value}</p>
                <p className="text-slate-400 text-sm mt-1">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Scan Section */}
      <section id="scan" className="py-16 scroll-mt-20">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-10">
            Analyze a Job Posting
          </h2>

          {!scanResult && (
            <ScanForm onScan={submitScan} isLoading={isLoading} isPro={isPro} usage={usage} />
          )}

          {error === 'MONTHLY_LIMIT_REACHED' ? (
            <div className="mt-6 bg-amber-500/10 border border-amber-500/30 rounded-lg p-6 text-center">
              <p className="text-amber-300 font-medium mb-2">You've used all 5 free scans this month</p>
              <p className="text-slate-400 text-sm mb-4">Upgrade to Pro for unlimited scans, URL scanning, and more.</p>
              <Link
                to="/pricing"
                className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-6 py-2 rounded-lg transition-colors"
              >
                Upgrade to Pro
              </Link>
            </div>
          ) : error ? (
            <div className="mt-6 bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-400 text-center">
              {error}
            </div>
          ) : null}

          {scanResult && (
            <div>
              <ScanResult result={scanResult} />
              <div className="text-center mt-8">
                <button
                  onClick={resetScan}
                  className="bg-slate-700 hover:bg-slate-600 text-white font-medium px-6 py-2.5 rounded-lg transition-colors"
                >
                  Scan Another
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-20">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-4">
            How It Works
          </h2>
          <p className="text-slate-400 text-center max-w-xl mx-auto mb-14">
            Three simple steps to protect yourself from fraudulent job postings.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                step: '1',
                title: 'Paste',
                description: 'Paste any job listing text from an email, job board, or message.',
              },
              {
                step: '2',
                title: 'Analyze',
                description: 'Our engine checks 17 scam indicators including pay, contact info, and language patterns.',
              },
              {
                step: '3',
                title: 'Results',
                description: 'Get a trust score and a detailed breakdown of red flags and safe signals.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="bg-slate-800 border border-slate-700 rounded-xl p-8 text-center hover:border-emerald-500/30 transition-colors group"
              >
                <div className="w-12 h-12 bg-emerald-600/20 text-emerald-400 rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-5 group-hover:bg-emerald-600/30 transition-colors">
                  {item.step}
                </div>
                <h3 className="text-xl font-semibold mb-3">{item.title}</h3>
                <p className="text-slate-400 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="py-20 bg-slate-800/50">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-4">
            Trusted by Job Seekers
          </h2>
          <p className="text-slate-400 text-center max-w-xl mx-auto mb-14">
            See what our users have to say about staying safe from job scams.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.name}
                className="bg-slate-800 border border-slate-700 rounded-xl p-6"
              >
                <p className="text-slate-300 text-sm leading-relaxed mb-4 italic">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <div>
                  <p className="text-white font-medium text-sm">{t.name}</p>
                  <p className="text-slate-500 text-xs">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Preview Section */}
      <section className="py-20">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-14">
            Simple Pricing
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto">
            {/* Free Tier */}
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 hover:border-slate-600 transition-colors">
              <h3 className="text-xl font-semibold mb-1">Free</h3>
              <p className="text-3xl font-bold mb-6">
                $0<span className="text-base font-normal text-slate-400">/month</span>
              </p>
              <ul className="space-y-3 text-slate-300">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> 5 scans per month
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Text analysis
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Basic red flags
                </li>
              </ul>
            </div>

            {/* Pro Tier */}
            <div className="bg-slate-800 border-2 border-emerald-500/50 rounded-xl p-8 relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-xs font-semibold px-3 py-1 rounded-full">
                POPULAR
              </div>
              <h3 className="text-xl font-semibold mb-1">Pro</h3>
              <p className="text-3xl font-bold mb-6">
                $9<span className="text-base font-normal text-slate-400">/month</span>
              </p>
              <ul className="space-y-3 text-slate-300 mb-6">
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Unlimited scans
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> URL scanning
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Full analysis
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Scan history & analytics
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> Share results
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-emerald-400">&#10003;</span> CSV export
                </li>
              </ul>
              <Link
                to="/pricing"
                className="block text-center bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
              >
                Upgrade to Pro
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-20 bg-slate-800/50">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-4">
            Frequently Asked Questions
          </h2>
          <p className="text-slate-400 text-center mb-12">
            Everything you need to know about Skeptik.
          </p>
          <div>
            {FAQ_ITEMS.map((item) => (
              <FAQItem key={item.q} item={item} />
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold mb-4">
            Don't fall for a fake job posting
          </h2>
          <p className="text-slate-400 mb-8 max-w-lg mx-auto">
            Join thousands of job seekers who use Skeptik to verify postings before applying.
          </p>
          <a
            href="#scan"
            className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-8 py-3 rounded-lg text-lg transition-colors"
          >
            Check a Job Posting Now
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-10 border-t border-slate-700/50">
        <div className="max-w-6xl mx-auto px-4 text-center text-slate-500 text-sm space-y-3">
          <div className="flex items-center justify-center gap-4">
            <Link to="/privacy" className="hover:text-slate-300 transition-colors">Privacy Policy</Link>
            <span>&middot;</span>
            <Link to="/terms" className="hover:text-slate-300 transition-colors">Terms of Service</Link>
            <span>&middot;</span>
            <Link to="/pricing" className="hover:text-slate-300 transition-colors">Pricing</Link>
          </div>
          <p>
            Skeptik is an educational tool and does not guarantee the legitimacy of any job posting.
            Always use your own judgment.
          </p>
          <p>&copy; 2026 Skeptik. Protect yourself from job scams.</p>
        </div>
      </footer>
    </div>
  )
}

export default Landing

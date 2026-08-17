import { Link } from 'react-router-dom'
import Navbar from './Navbar'
import VerificationBanner from './VerificationBanner'

export default function Layout({ children }) {
  return (
    <div className="min-h-screen bg-base relative flex flex-col">
      {/* Ambient blue glow */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden="true">
        <div className="absolute top-[20%] left-1/2 -translate-x-1/2 w-[600px] h-[400px] rounded-full blur-[120px]" style={{ background: 'radial-gradient(ellipse, rgba(59, 130, 246, 0.08) 0%, transparent 70%)' }} />
        <div className="absolute bottom-[10%] left-[30%] w-[300px] h-[300px] rounded-full blur-[100px]" style={{ background: 'radial-gradient(ellipse, rgba(59, 130, 246, 0.05) 0%, transparent 70%)' }} />
      </div>
      <div className="relative z-10 flex flex-col flex-1">
        <Navbar />
        <VerificationBanner />
        <main className="flex-1">{children}</main>
        {/* Lives here rather than on the landing page so Privacy, Terms and a support address
            are reachable from every route — including /signup and shared results. */}
        <footer className="w-full text-center text-[11px] text-ink-3 tracking-[0.3px] py-8 px-6">
          <Link to="/privacy" className="hover:text-ink-2 transition-colors">Privacy</Link>
          {' · '}
          <Link to="/terms" className="hover:text-ink-2 transition-colors">Terms</Link>
          {' · '}
          <a href="mailto:support@skeptik.app" className="hover:text-ink-2 transition-colors">Contact</a>
          {' · '}
          <span>&copy; 2026 Skeptik</span>
        </footer>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { HiMenu, HiX } from 'react-icons/hi'

function SkeptikLogo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="10" stroke="#3b82f6" strokeWidth="2.5" fill="none"/>
      <line x1="21.5" y1="21.5" x2="29" y2="29" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round"/>
      <line x1="9" y1="9" x2="19" y2="19" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" opacity="0.5"/>
    </svg>
  )
}

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleLogout = async () => {
    await logout()
    setMobileMenuOpen(false)
    navigate('/')
  }

  return (
    <nav className="relative z-50">
      <div className="max-w-[720px] mx-auto px-6 py-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <SkeptikLogo />
          <span className="font-display text-[15px] font-bold tracking-[2.5px] uppercase text-ink">
            Skeptik
          </span>
        </Link>

        {/* Desktop */}
        <div className="hidden md:flex items-center gap-6">
          {user ? (
            <>
              <Link to="/dashboard" className="text-[13px] text-ink-2 hover:text-ink transition-colors">
                Dashboard
              </Link>
              <Link to="/pricing" className="text-[13px] text-ink-2 hover:text-ink transition-colors">
                Pricing
              </Link>
              <Link to="/settings" className="text-[13px] text-ink-2 hover:text-ink transition-colors">
                Settings
              </Link>
              <span className="text-[11px] text-ink-3 font-mono truncate max-w-[140px]">{user.email}</span>
              <button onClick={handleLogout} className="text-[13px] text-ink-3 hover:text-ink transition-colors cursor-pointer">
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/pricing" className="text-[13px] text-ink-2 hover:text-ink transition-colors">
                Pricing
              </Link>
              <Link to="/login" className="text-[13px] text-ink-2 hover:text-ink transition-colors">
                Log in
              </Link>
            </>
          )}
        </div>

        {/* Mobile hamburger */}
        <button
          className="md:hidden text-ink-2 hover:text-ink cursor-pointer"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? <HiX className="text-xl" /> : <HiMenu className="text-xl" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-edge/50 px-6 py-4 space-y-3 bg-base/95 backdrop-blur-md">
          {user ? (
            <>
              <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)} className="block text-[13px] text-ink-2 hover:text-ink transition-colors">Dashboard</Link>
              <Link to="/pricing" onClick={() => setMobileMenuOpen(false)} className="block text-[13px] text-ink-2 hover:text-ink transition-colors">Pricing</Link>
              <Link to="/settings" onClick={() => setMobileMenuOpen(false)} className="block text-[13px] text-ink-2 hover:text-ink transition-colors">Settings</Link>
              <span className="block text-[11px] text-ink-3 font-mono">{user.email}</span>
              <button onClick={handleLogout} className="block text-[13px] text-ink-3 hover:text-ink transition-colors cursor-pointer">Log out</button>
            </>
          ) : (
            <>
              <Link to="/pricing" onClick={() => setMobileMenuOpen(false)} className="block text-[13px] text-ink-2 hover:text-ink transition-colors">Pricing</Link>
              <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="block text-[13px] text-ink-2 hover:text-ink transition-colors">Log in</Link>
            </>
          )}
        </div>
      )}
    </nav>
  )
}

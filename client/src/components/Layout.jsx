import Navbar from './Navbar'
import VerificationBanner from './VerificationBanner'

export default function Layout({ children }) {
  return (
    <div className="min-h-screen bg-base relative">
      {/* Ambient blue glow */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden="true">
        <div className="absolute top-[20%] left-1/2 -translate-x-1/2 w-[600px] h-[400px] rounded-full blur-[120px]" style={{ background: 'radial-gradient(ellipse, rgba(59, 130, 246, 0.08) 0%, transparent 70%)' }} />
        <div className="absolute bottom-[10%] left-[30%] w-[300px] h-[300px] rounded-full blur-[100px]" style={{ background: 'radial-gradient(ellipse, rgba(59, 130, 246, 0.05) 0%, transparent 70%)' }} />
      </div>
      <div className="relative z-10">
        <Navbar />
        <VerificationBanner />
        <main>{children}</main>
      </div>
    </div>
  )
}

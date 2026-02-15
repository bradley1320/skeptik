import Navbar from './Navbar'
import VerificationBanner from './VerificationBanner'

export default function Layout({ children }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800">
      <Navbar />
      <VerificationBanner />
      <main>{children}</main>
    </div>
  )
}

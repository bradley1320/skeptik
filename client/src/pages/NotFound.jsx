import { useEffect } from 'react'
import { Link } from 'react-router-dom'

function NotFound() {
  useEffect(() => { document.title = 'Not found — Skeptik' }, [])
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="text-center px-6">
        <h1 className="font-display text-5xl font-bold text-signal mb-4">404</h1>
        <p className="text-lg text-ink-2 mb-8">This page doesn't exist.</p>
        <Link
          to="/"
          className="inline-block font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal hover:bg-signal-hover rounded-[6px] px-6 py-2.5 transition-colors"
        >
          Back to Home
        </Link>
      </div>
    </div>
  )
}

export default NotFound

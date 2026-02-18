import { Link } from 'react-router-dom'

function NotFound() {
  return (
    <div className="text-white min-h-[60vh] flex items-center justify-center">
      <div className="text-center px-4">
        <h1 className="text-6xl font-bold text-emerald-400 mb-4">404</h1>
        <p className="text-xl text-slate-300 mb-8">Page not found</p>
        <Link
          to="/"
          className="inline-block bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors"
        >
          Back to Home
        </Link>
      </div>
    </div>
  )
}

export default NotFound

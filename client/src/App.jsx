import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ErrorBoundary from './components/ErrorBoundary'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import { reloadOnceForStaleChunk, clearStaleChunkFlag } from './lib/staleChunk'

// Routes are code-split, so each of these fetches a content-hashed file at navigation time. If a
// deploy has replaced those files since this document was served, the fetch 404s. Reload once to
// pick up the new index.html rather than showing an error screen for a stale tab.
function lazyRoute(factory) {
  return lazy(async () => {
    try {
      const module = await factory()
      clearStaleChunkFlag()
      return module
    } catch (err) {
      if (reloadOnceForStaleChunk()) {
        // Never settles: the page is reloading, and resolving would flash the route first.
        return new Promise(() => {})
      }
      throw err
    }
  })
}

const Landing = lazyRoute(() => import('./pages/Landing'))
const Login = lazyRoute(() => import('./pages/Login'))
const Signup = lazyRoute(() => import('./pages/Signup'))
const Dashboard = lazyRoute(() => import('./pages/Dashboard'))
const Settings = lazyRoute(() => import('./pages/Settings'))
const VerifyEmail = lazyRoute(() => import('./pages/VerifyEmail'))
const ForgotPassword = lazyRoute(() => import('./pages/ForgotPassword'))
const ResetPassword = lazyRoute(() => import('./pages/ResetPassword'))
const SharedScan = lazyRoute(() => import('./pages/SharedScan'))
const Privacy = lazyRoute(() => import('./pages/Privacy'))
const Terms = lazyRoute(() => import('./pages/Terms'))
const NotFound = lazyRoute(() => import('./pages/NotFound'))

function LoadingSpinner() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <svg className="animate-spin h-8 w-8 text-signal" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
      <AuthProvider>
        <Layout>
          <Suspense fallback={<LoadingSpinner />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
              <Route path="/shared/:token" element={<SharedScan />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </Layout>
      </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  )
}

export default App

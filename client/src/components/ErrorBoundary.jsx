import { Component } from 'react'
import * as Sentry from '@sentry/react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught:', error, info.componentStack)
    Sentry.captureException(error, { extra: { componentStack: info.componentStack } })
  }

  // A failed chunk import that got this far has already survived one reload (see lib/staleChunk),
  // so it is not simply a stale tab — but refreshing is still the right advice, and calling it
  // "unexpected" when the app has just been updated is misleading.
  isStaleBuildError() {
    const message = String(this.state.error?.message || '')
    return /dynamically imported module|Importing a module script failed|Failed to fetch dynamically/i.test(message)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center px-6">
          <div className="text-center">
            <h1 className="font-display text-xl font-bold text-ink mb-3">
              {this.isStaleBuildError() ? 'Skeptik was updated' : 'Something went wrong'}
            </h1>
            <p className="text-ink-2 text-sm mb-6">
              {this.isStaleBuildError()
                ? 'A new version shipped while this page was open. Reload to pick it up — a posting you had pasted but not yet scanned is still here.'
                : 'An unexpected error occurred. Please try refreshing the page.'}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null })
                // A stale build just needs a fresh document; keep the user on the page they were
                // trying to reach rather than sending them home.
                if (this.isStaleBuildError()) window.location.reload()
                else window.location.href = '/'
              }}
              className="inline-block font-display font-semibold text-[13px] tracking-[1px] uppercase text-white bg-signal-deep hover:bg-signal rounded-[6px] px-6 py-2.5 transition-colors cursor-pointer"
            >
              {this.isStaleBuildError() ? 'Reload' : 'Go Home'}
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

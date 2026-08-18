// The ring spinner, which existed verbatim in three files before this.
export default function Spinner({ className = 'h-6 w-6' }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={`animate-spin rounded-full border-b-2 border-signal ${className}`}
    />
  )
}

import { Navigate } from 'react-router-dom'
import Spinner from './Spinner'
import { useAuth } from '../hooks/useAuth'

export default function ProtectedRoute({ children }) {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Spinner />
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />
  return children
}

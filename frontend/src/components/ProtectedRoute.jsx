import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Skeleton } from './ui'

/** Redirects to /login when not signed in. adminOnly blocks teacher accounts. */
export default function ProtectedRoute({ children, adminOnly = false }) {
  const { school, user, loading } = useAuth()
  if (!localStorage.getItem('pg_token')) return <Navigate to="/login" replace />
  if (loading || !school) return <Skeleton rows={3} />
  if (adminOnly && user?.role !== 'admin') return <Navigate to="/dashboard" replace />
  return children
}

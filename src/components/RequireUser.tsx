import { Navigate, Outlet } from 'react-router-dom'
import { useStore } from '../lib/store'

export function RequireUser() {
  const { ready, user, onboarded } = useStore()
  if (!ready) return null
  if (!user) return <Navigate to={onboarded ? '/login' : '/welcome'} replace />
  return <Outlet />
}

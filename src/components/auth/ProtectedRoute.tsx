import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthContext'

export type ProtectedRole = 'admin' | 'hod' | 'coordinator' | 'student' | 'faculty'
const homeForRole: Record<ProtectedRole, string> = { admin: '/admin/dashboard', hod: '/hod/dashboard', coordinator: '/coordinator/dashboard', student: '/student/dashboard', faculty: '/faculty/dashboard' }

export function ProtectedRoute({ role }: { role: ProtectedRole }) {
  const { user, profile, loading } = useAuth()
  if (loading) return <main className="grid min-h-screen place-items-center text-slate-600">Loading your account…</main>
  if (!user) return <Navigate to="/login" replace />
  if (!profile) return <main className="grid min-h-screen place-items-center p-6 text-center text-slate-700">Your profile is not ready. Contact support if this continues.</main>
  if (!profile.is_active) return <main className="grid min-h-screen place-items-center p-6 text-center text-slate-700">This account is inactive. Contact your administrator.</main>
  if (profile.role !== role) return <Navigate to={homeForRole[profile.role]} replace />
  if (role === 'faculty' && !profile.faculty_verified) return <Navigate to="/faculty/pending" replace />
  return <Outlet />
}

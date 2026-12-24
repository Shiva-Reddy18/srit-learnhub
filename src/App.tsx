import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from './features/auth/AuthContext'
import { LoginPage, SetPasswordPage } from './features/auth/AuthPages'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { FacultyDashboard } from './features/faculty/FacultyDashboard'
import { MySubjectsPage } from './features/subjects/MySubjectsPage'
import { SubjectModulesPage } from './features/modules/SubjectModulesPage'
import { LessonManagementPage } from './features/lessons/LessonManagementPage'
import { LessonContentEditorPage } from './features/lessons/LessonContentEditorPage'
import { AdminDashboard } from './features/admin/AdminDashboard'
import { AdminUserManagement } from './features/admin/AdminUserManagement'
import { AdminSubjectsPage } from './features/subjects/AdminSubjectsPage'
import { AdminDepartmentsPage } from './features/departments/AdminDepartmentsPage'
import { CoordinatorDashboard } from './features/coordinator/CoordinatorDashboard'
import { HODDashboard } from './features/hod/HODDashboard'
import { HODStudentsPage } from './features/hod/HODStudentsPage'
import { HODSubjectsPage } from './features/hod/HODSubjectsPage'

function Placeholder({ role }: { role: string }) {
  const { profile } = useAuth()
  return <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16"><div className="flex justify-end"><button onClick={() => void import('./services/supabase').then(({supabase})=>supabase.auth.signOut())} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"><LogOut size={16}/> Log out</button></div><h1 className="mt-8 text-3xl font-bold text-slate-900">{role} area</h1><p className="mt-3 text-slate-600">Signed in as {profile?.full_name}. Dashboard features will be added in a later phase.</p></main>
}

function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16">
      <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-indigo-600">SRIT Â· Computer Science and Machine Learning</p>
      <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">Welcome to LearnHub</h1>
      <p className="mt-4 max-w-xl text-lg leading-8 text-slate-600">Your academic learning, teaching, and assessment space, exclusively for the SRIT Computer Science and Machine Learning Department.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link to="/login" className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">Student / Faculty Login</Link>
      </div>
      <p className="mt-5 text-sm text-slate-500">Accounts are provided by your SRIT administrator.</p>
    </main>
  )
}

export default function App() {
  return <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/auth/set-password" element={<SetPasswordPage />} />
    <Route path="/faculty/pending" element={<main className="grid min-h-screen place-items-center p-6 text-center"><section><h1 className="text-2xl font-bold text-slate-900">Verification pending</h1><p className="mt-2 text-slate-600">Your faculty account needs authorization before access is granted.</p><button className="mt-5 text-indigo-700" onClick={() => void import('./services/supabase').then(({supabase})=>supabase.auth.signOut())}>Log out</button></section></main>} />
    <Route element={<ProtectedRoute role="student" />}><Route path="/student/dashboard" element={<Placeholder role="Student" />} /></Route>
    <Route element={<ProtectedRoute role="hod" />}>
      <Route path="/hod/dashboard" element={<HODDashboard />} />
      <Route path="/hod/students" element={<HODStudentsPage />} />
      <Route path="/hod/subjects" element={<HODSubjectsPage />} />
    </Route>
    <Route element={<ProtectedRoute role="coordinator" />}>
      <Route path="/coordinator/dashboard" element={<CoordinatorDashboard />} />
      <Route path="/coordinator/subjects" element={<CoordinatorDashboard />} />
      <Route path="/coordinator/subjects/:subjectId/modules" element={<SubjectModulesPage />} />
      <Route path="/coordinator/modules/:moduleId/lessons" element={<LessonManagementPage />} />
      <Route path="/coordinator/lessons/:lessonId/editor" element={<LessonContentEditorPage />} />
    </Route>
    <Route element={<ProtectedRoute role="admin" />}>
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/admin/users" element={<AdminUserManagement />} />
      <Route path="/admin/subjects" element={<AdminSubjectsPage />} />
      <Route path="/admin/departments" element={<AdminDepartmentsPage />} />
      <Route path="/admin/coordinators" element={<AdminDashboard section="Course Coordinators" />} />
      <Route path="/admin/profile" element={<AdminDashboard section="Profile" />} />
    </Route>
    <Route element={<ProtectedRoute role="faculty" />}>
      <Route path="/faculty/dashboard" element={<FacultyDashboard />} />
      <Route path="/faculty/subjects" element={<MySubjectsPage />} />
      <Route path="/faculty/subjects/:subjectId/modules" element={<SubjectModulesPage />} />
      <Route path="/faculty/modules/:moduleId/lessons" element={<LessonManagementPage />} />
      <Route path="/faculty/lessons/:lessonId/editor" element={<LessonContentEditorPage />} />
      <Route path="/faculty/classes" element={<FacultyDashboard />} />
      <Route path="/faculty/progress" element={<FacultyDashboard />} />
      <Route path="/faculty/assessments" element={<FacultyDashboard />} />
      <Route path="/faculty/profile" element={<FacultyDashboard />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
}



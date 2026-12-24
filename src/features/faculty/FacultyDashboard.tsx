import { useLocation } from 'react-router-dom'
import { BookOpen, ClipboardCheck, GraduationCap, UsersRound } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { FacultySidebar } from './components/FacultySidebar'
import { FacultyTopbar } from './components/FacultyTopbar'
import { OverviewCard } from './components/OverviewCard'

const sections: Record<string, { title: string; description: string }> = {
  '/faculty/classes': { title: 'My Classes', description: 'Your classes and enrolled learners will appear here.' },
  '/faculty/progress': { title: 'Student Progress', description: 'Progress information will appear here when connected.' },
  '/faculty/assessments': { title: 'Assessments', description: 'Assessments awaiting your attention will appear here.' },
  '/faculty/profile': { title: 'Profile', description: 'Your faculty profile details.' },
}

function EmptyActivity() { return <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 text-center"><span className="grid size-11 place-items-center rounded-full bg-white text-slate-400 shadow-sm"><ClipboardCheck size={19}/></span><p className="mt-3 text-sm font-semibold text-slate-700">No recent activity yet</p><p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">Updates from your teaching workspace will show up here.</p></div> }

export function FacultyDashboard() {
  const { profile } = useAuth(); const location = useLocation(); const section = sections[location.pathname]
  return <div className="min-h-screen bg-slate-50/80"><FacultySidebar/><div className="min-h-screen lg:pl-68"><FacultyTopbar/><main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">
    {section ? <><div><p className="text-xs font-semibold uppercase tracking-[.15em] text-indigo-600">Faculty workspace</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{section.title}</h1><p className="mt-2 text-sm text-slate-600">{section.description}</p></div>{location.pathname==='/faculty/profile'&&<div className="mt-7 max-w-2xl rounded-2xl border border-slate-200 bg-white p-6"><dl className="grid gap-5 sm:grid-cols-2"><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Full name</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{profile?.full_name}</dd></div><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Faculty ID</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{profile?.faculty_id || '—'}</dd></div><div><dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Email</dt><dd className="mt-1 text-sm font-semibold text-slate-800">{profile?.email}</dd></div></dl></div>}<div className="mt-7 max-w-3xl"><EmptyActivity/></div></> : <>
      <div><p className="text-xs font-semibold uppercase tracking-[.15em] text-indigo-600">Faculty workspace</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Welcome back, {profile?.full_name.split(' ')[0]}</h1><p className="mt-2 text-sm text-slate-600">Here’s an overview of your teaching activity.</p></div>
      <section aria-label="Teaching overview" className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><OverviewCard title="Assigned subjects" icon={BookOpen} accent="bg-indigo-50 text-indigo-600"/><OverviewCard title="Assigned classes" icon={GraduationCap} accent="bg-violet-50 text-violet-600"/><OverviewCard title="Students" icon={UsersRound} accent="bg-sky-50 text-sky-600"/><OverviewCard title="Pending evaluations" icon={ClipboardCheck} accent="bg-amber-50 text-amber-600"/></section>
      <section className="mt-8 grid gap-5 xl:grid-cols-[1.5fr_1fr]"><article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-950/[.02] sm:p-6"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-semibold text-slate-900">Recent activity</h2><p className="mt-1 text-xs text-slate-500">A live view of updates across your workspace</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">Coming soon</span></div><EmptyActivity/></article><article className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-5 sm:p-6"><span className="grid size-10 place-items-center rounded-xl bg-white text-indigo-600 shadow-sm"><BookOpen size={19}/></span><h2 className="mt-4 font-semibold text-slate-900">Your teaching space</h2><p className="mt-2 text-sm leading-6 text-slate-600">Subjects assigned by your Admin will appear in My Subjects.</p></article></section>
      <p className="mt-7 text-center text-xs text-slate-400">SRIT LearnHub <span className="mx-1">·</span> CSM Department</p>
    </>}
    </main></div></div>
}

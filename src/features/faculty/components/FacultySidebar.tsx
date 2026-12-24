import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Activity, BookOpen, BookOpenCheck, ChartNoAxesCombined, ClipboardCheck, GraduationCap, LayoutDashboard, LogOut, Menu, UserRound, X } from 'lucide-react'
import { supabase } from '../../../services/supabase'

const items = [
  { label: 'Overview', to: '/faculty/dashboard', icon: LayoutDashboard, end: true },
  { label: 'My Subjects', to: '/faculty/subjects', icon: BookOpen },
  { label: 'My Classes', to: '/faculty/classes', icon: GraduationCap },
  { label: 'Student Progress', to: '/faculty/progress', icon: ChartNoAxesCombined },
  { label: 'Assessments', to: '/faculty/assessments', icon: ClipboardCheck },
  { label: 'Profile', to: '/faculty/profile', icon: UserRound },
]

export function FacultySidebar() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const logout = async () => { await supabase.auth.signOut(); navigate('/login', { replace: true }) }
  return <>
    <button onClick={() => setOpen(true)} aria-label="Open navigation" className="fixed left-4 top-4 z-40 rounded-lg border border-slate-200 bg-white p-2 text-slate-700 shadow-sm lg:hidden"><Menu size={20}/></button>
    {open && <button className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden" aria-label="Close navigation overlay" onClick={() => setOpen(false)}/>}
    <aside className={`fixed inset-y-0 left-0 z-50 flex w-68 flex-col border-r border-slate-200 bg-white px-4 py-5 transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex h-12 items-center justify-between px-2"><div className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-white"><BookOpenCheck size={19}/></span><span className="font-bold tracking-tight text-slate-900">SRIT <span className="text-indigo-600">LearnHub</span></span></div><button onClick={() => setOpen(false)} aria-label="Close navigation" className="rounded-lg p-2 text-slate-500 lg:hidden"><X size={18}/></button></div>
      <p className="mb-3 mt-9 px-3 text-[11px] font-semibold uppercase tracking-[.16em] text-slate-400">Teaching workspace</p>
      <nav className="space-y-1">{items.map(({ label, to, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)} className={({isActive}) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}><Icon size={18} strokeWidth={1.8}/>{label}</NavLink>)}</nav>
      <div className="mt-auto rounded-xl bg-slate-50 p-3"><div className="flex items-center gap-2 text-xs font-semibold text-slate-700"><Activity size={15} className="text-indigo-600"/> CSM Faculty Workspace</div><p className="mt-1.5 pl-[23px] text-[11px] leading-4 text-slate-500">Academic tools for the SRIT CSM Department</p></div>
      <button onClick={() => void logout()} className="mt-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700"><LogOut size={18} strokeWidth={1.8}/>Logout</button>
    </aside>
  </>
}

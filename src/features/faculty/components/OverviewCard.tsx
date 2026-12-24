import type { LucideIcon } from 'lucide-react'

export function OverviewCard({ title, icon: Icon, accent }: { title: string; icon: LucideIcon; accent: string }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-950/[.02]"><div className="flex items-start justify-between"><p className="text-sm font-medium text-slate-600">{title}</p><span className={`grid size-9 place-items-center rounded-xl ${accent}`}><Icon size={18}/></span></div><p className="mt-5 text-3xl font-semibold tracking-tight text-slate-300">—</p><p className="mt-1 text-xs text-slate-500">Data not connected yet</p></article>
}

import { useMemo, useState } from 'react'
import { LoaderCircle, Plus, UserRound, UserRoundX } from 'lucide-react'
import { adminSubjectError, assignTeachingFaculty, setTeachingAssignmentActive, type SubjectFacultyAssignment, type TeachingFaculty } from './adminSubjectService'

type Props = {
  subjectId: string
  faculty: TeachingFaculty[]
  assignments: SubjectFacultyAssignment[]
  academicYear: string
  semester: string
  onChanged: () => Promise<void>
}

export function SubjectFacultyAssignments({ subjectId, faculty, assignments, academicYear, semester, onChanged }: Props) {
  const [selectedFaculty, setSelectedFaculty] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const currentAssignments = useMemo(() => assignments.filter(item => item.subject_id === subjectId && item.academic_year === academicYear && item.semester === semester), [assignments, subjectId, academicYear, semester])
  const activeFacultyIds = new Set(currentAssignments.filter(item => item.is_active).map(item => item.faculty_id))

  const assign = async () => {
    if (!selectedFaculty.length) return
    setBusy(true)
    setError('')
    try {
      await Promise.all(selectedFaculty.map(facultyId => assignTeachingFaculty(subjectId, facultyId, academicYear, semester)))
      setSelectedFaculty([])
      await onChanged()
    } catch (cause) {
      setError(adminSubjectError(cause))
    } finally {
      setBusy(false)
    }
  }

  const setActive = async (assignment: SubjectFacultyAssignment, active: boolean) => {
    setBusy(true)
    setError('')
    try {
      await setTeachingAssignmentActive(assignment.id, active)
      await onChanged()
    } catch (cause) {
      setError(adminSubjectError(cause))
    } finally {
      setBusy(false)
    }
  }

  return <section className="mt-4 border-t border-slate-100 pt-4">
    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><UserRound size={13}/>Teaching faculty · {academicYear} · Semester {semester}</div>
    {currentAssignments.length ? <ul className="mt-2 space-y-2">{currentAssignments.map(assignment => {
      const person = faculty.find(item => item.id === assignment.faculty_id)
      return <li key={assignment.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
        <span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-800">{person?.full_name ?? 'Faculty account'}</span><span className="block truncate text-xs text-slate-500">{person?.faculty_id ?? person?.email ?? 'Previously assigned'}{!assignment.is_active&&' · Inactive'}</span></span>
        <button type="button" disabled={busy} onClick={() => void setActive(assignment, !assignment.is_active)} className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${assignment.is_active?'text-red-600 hover:bg-red-50':'text-emerald-700 hover:bg-emerald-50'}`}>
          {assignment.is_active ? <><UserRoundX size={13} className="mr-1 inline"/>Remove</> : 'Reactivate'}
        </button>
      </li>
    })}</ul> : <p className="mt-2 text-xs text-slate-400">No faculty assigned for this term.</p>}
    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
      <label className="min-w-0 flex-1 text-xs font-medium text-slate-600">Assign faculty
        <select multiple size={Math.min(Math.max(faculty.length, 2), 5)} value={selectedFaculty} onChange={event => setSelectedFaculty(Array.from(event.currentTarget.selectedOptions, option => option.value))} aria-label="Select teaching faculty" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100">
          {faculty.map(person => <option key={person.id} value={person.id} disabled={activeFacultyIds.has(person.id)}>{person.full_name} · {person.faculty_id ?? person.email}{activeFacultyIds.has(person.id) ? ' · Assigned' : ''}</option>)}
        </select>
      </label>
      <button type="button" disabled={busy || !selectedFaculty.length} onClick={() => void assign()} className="inline-flex h-fit items-center justify-center gap-1 rounded-lg border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 sm:mt-5">
        {busy ? <LoaderCircle size={14} className="animate-spin"/> : <Plus size={14}/>}Assign selected
      </button>
    </div>
    {faculty.length === 0 && <p className="mt-2 text-xs text-slate-400">No active, verified faculty accounts are available.</p>}
    {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
  </section>
}

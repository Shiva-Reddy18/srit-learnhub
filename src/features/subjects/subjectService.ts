import { supabase } from '../../services/supabase'
import type { Subject, SubjectInput } from './types'

export async function listMySubjects(facultyId: string, academicYear?: string, semester?: string) {
  const ownedRequest = supabase.from('subjects').select('*').eq('created_by', facultyId).order('created_at', { ascending: false })
  const [ownedResult, assignmentResult] = await Promise.all([
    ownedRequest,
    academicYear && semester
      ? supabase.from('subject_faculty_assignments').select('subject_id').eq('faculty_id', facultyId).eq('academic_year', academicYear).eq('semester', semester).eq('is_active', true)
      : Promise.resolve(null),
  ])
  if (ownedResult.error) throw ownedResult.error
  if (assignmentResult?.error) throw assignmentResult.error

  const ownedSubjects = (ownedResult.data ?? []) as Subject[]
  const ownedIds = new Set(ownedSubjects.map(subject => subject.id))
  const assignedIds = [...new Set((assignmentResult?.data ?? []).map(assignment => assignment.subject_id).filter(id => !ownedIds.has(id)))]
  if (!assignedIds.length) return ownedSubjects

  const { data: assignedSubjects, error } = await supabase.from('subjects').select('*').in('id', assignedIds).order('created_at', { ascending: false })
  if (error) throw error
  return [...ownedSubjects, ...((assignedSubjects ?? []) as Subject[])].sort((left, right) => right.created_at.localeCompare(left.created_at))
}

export async function updateSubject(id: string, input: SubjectInput) {
  const { error } = await supabase.from('subjects').update(input).eq('id', id)
  if (error) throw error
}

export async function deleteSubject(id: string) {
  const { error } = await supabase.from('subjects').delete().eq('id', id)
  if (error) throw error
}

export function subjectError(error: unknown) {
  const text = error instanceof Error ? error.message : 'Something went wrong. Please try again.'
  if (/duplicate key|subjects_code_key/i.test(text)) return 'That subject code is already in use. Choose a unique code.'
  if (/row-level security|permission denied/i.test(text)) return 'You do not have permission to manage subjects. Only verified faculty can manage their own subjects.'
  return text
}

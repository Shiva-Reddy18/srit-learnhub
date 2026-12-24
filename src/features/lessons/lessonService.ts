import { supabase } from '../../services/supabase'
import type { Lesson, LessonContext, LessonInput } from './types'

export async function getOwnedLessonContext(moduleId: string, _facultyId: string) {
  const { data, error } = await supabase.from('modules').select('id,title,module_number,subject_id,subjects!inner(id,name,code)').eq('id', moduleId).maybeSingle()
  if (error) throw error
  if (!data) return null
  const subject = Array.isArray(data.subjects) ? data.subjects[0] : data.subjects
  if (!subject) return null
  return { module_id: data.id, module_title: data.title, module_number: data.module_number, subject_id: data.subject_id, subject_name: subject.name, subject_code: subject.code } as LessonContext
}

export async function listLessons(moduleId: string) {
  const { data, error } = await supabase.from('lessons').select('*').eq('module_id', moduleId).order('lesson_number', { ascending: true })
  if (error) throw error
  return (data ?? []) as Lesson[]
}

export async function createLesson(moduleId: string, facultyId: string, input: LessonInput, lessonNumber: number) {
  const { error } = await supabase.from('lessons').insert({ ...input, module_id: moduleId, created_by: facultyId, lesson_number: lessonNumber })
  if (error) throw error
}

export async function updateLesson(id: string, input: LessonInput) {
  const { error } = await supabase.from('lessons').update(input).eq('id', id)
  if (error) throw error
}

export async function deleteLesson(id: string) {
  const { error } = await supabase.from('lessons').delete().eq('id', id)
  if (error) throw error
}

export async function swapLessonOrder(first: Lesson, second: Lesson) {
  const { data, error: readError } = await supabase.from('lessons').select('lesson_number').eq('module_id', first.module_id).order('lesson_number', { ascending: false }).limit(1).maybeSingle()
  if (readError) throw readError
  const temporary = (data?.lesson_number ?? 0) + 1
  const { error: a } = await supabase.from('lessons').update({ lesson_number: temporary }).eq('id', first.id)
  if (a) throw a
  const { error: b } = await supabase.from('lessons').update({ lesson_number: first.lesson_number }).eq('id', second.id)
  if (b) throw b
  const { error: c } = await supabase.from('lessons').update({ lesson_number: second.lesson_number }).eq('id', first.id)
  if (c) throw c
}

export function lessonError(error: unknown) {
  const text = error instanceof Error ? error.message : 'Something went wrong. Please try again.'
  if (/row-level security|permission denied/i.test(text)) return 'You do not have permission to manage lessons in this module.'
  if (/duplicate key/i.test(text)) return 'That lesson number is already in use. Refresh and try again.'
  return text
}

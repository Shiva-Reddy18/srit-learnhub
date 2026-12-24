import { supabase } from '../../services/supabase'
import type { Module, ModuleInput, SubjectSummary } from './types'

export async function getOwnedSubject(subjectId: string, _facultyId: string) {
  const { data, error } = await supabase.from('subjects').select('id,name,code,description').eq('id', subjectId).maybeSingle()
  if (error) throw error
  return data as SubjectSummary | null
}

export async function listModules(subjectId: string) {
  const { data, error } = await supabase.from('modules').select('*').eq('subject_id', subjectId).order('module_number', { ascending: true })
  if (error) throw error
  return (data ?? []) as Module[]
}

export async function createModule(subjectId: string, facultyId: string, input: ModuleInput, nextNumber: number) {
  const { error } = await supabase.from('modules').insert({ ...input, subject_id: subjectId, created_by: facultyId, module_number: nextNumber })
  if (error) throw error
}

export async function updateModule(moduleId: string, input: ModuleInput) {
  const { error } = await supabase.from('modules').update(input).eq('id', moduleId)
  if (error) throw error
}

export async function deleteModule(moduleId: string) {
  const { error } = await supabase.from('modules').delete().eq('id', moduleId)
  if (error) throw error
}

export async function swapModuleOrder(first: Module, second: Module) {
  const { data, error: readError } = await supabase.from('modules').select('module_number').eq('subject_id', first.subject_id).order('module_number', { ascending: false }).limit(1).maybeSingle()
  if (readError) throw readError
  const temporaryNumber = (data?.module_number ?? 0) + 1
  const { error: firstError } = await supabase.from('modules').update({ module_number: temporaryNumber }).eq('id', first.id)
  if (firstError) throw firstError
  const { error: secondError } = await supabase.from('modules').update({ module_number: first.module_number }).eq('id', second.id)
  if (secondError) throw secondError
  const { error: finalError } = await supabase.from('modules').update({ module_number: second.module_number }).eq('id', first.id)
  if (finalError) throw finalError
}

export function moduleError(error: unknown) {
  const text = error instanceof Error ? error.message : 'Something went wrong. Please try again.'
  if (/row-level security|permission denied/i.test(text)) return 'You do not have permission to manage modules for this subject.'
  if (/duplicate key/i.test(text)) return 'That module number is already in use. Refresh and try again.'
  return text
}

import { supabase } from '../../services/supabase'
import type { EditorLesson, LessonBlock } from './editorTypes'

export async function getOwnedEditorLesson(lessonId: string, _facultyId: string) {
  const { data, error } = await supabase.from('lessons').select('id,title,description,status,module_id,modules!inner(id,title,module_number,subject_id,subjects!inner(id,name,code))').eq('id', lessonId).maybeSingle()
  if (error) throw error
  if (!data) return null
  const module = Array.isArray(data.modules) ? data.modules[0] : data.modules
  const subject = module && (Array.isArray(module.subjects) ? module.subjects[0] : module.subjects)
  if (!module || !subject) return null
  return { id: data.id, title: data.title, description: data.description, status: data.status, module_id: data.module_id, module_title: module.title, module_number: module.module_number, subject_id: module.subject_id, subject_name: subject.name, subject_code: subject.code } as EditorLesson
}

export async function getLessonBlocks(lessonId: string) {
  const { data, error } = await supabase.from('lesson_blocks').select('*').eq('lesson_id', lessonId).order('display_order', { ascending: true })
  if (error) throw error
  return (data ?? []) as LessonBlock[]
}

export async function saveLessonBlocks(lessonId: string, blocks: LessonBlock[]) {
  const { data: existing, error: listError } = await supabase.from('lesson_blocks').select('id,display_order').eq('lesson_id', lessonId)
  if (listError) throw listError
  const temporaryBase = Math.max(0, ...(existing ?? []).map(block => block.display_order)) + (existing?.length ?? 0) + 1
  for (const [index, block] of (existing ?? []).entries()) {
    const { error } = await supabase.from('lesson_blocks').update({ display_order: temporaryBase + index }).eq('id', block.id)
    if (error) throw error
  }
  const keepIds: string[] = []
  for (const [index, block] of blocks.entries()) {
    const payload = { lesson_id: lessonId, block_type: block.block_type, content: block.content, display_order: index + 1 }
    if (block.id.startsWith('new-')) {
      const { data, error } = await supabase.from('lesson_blocks').insert(payload).select('id').single()
      if (error) throw error
      keepIds.push(data.id)
    } else {
      const { error } = await supabase.from('lesson_blocks').update(payload).eq('id', block.id).eq('lesson_id', lessonId)
      if (error) throw error
      keepIds.push(block.id)
    }
  }
  let removeQuery = supabase.from('lesson_blocks').delete().eq('lesson_id', lessonId)
  if (keepIds.length) removeQuery = removeQuery.not('id', 'in', `(${keepIds.join(',')})`)
  const { error } = await removeQuery
  if (error) throw error
}

export async function setLessonStatus(lessonId: string, status: 'draft' | 'published') {
  const { error } = await supabase.from('lessons').update({ status }).eq('id', lessonId)
  if (error) throw error
}

export async function uploadLessonImage(lessonId: string, file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'img'
  const path = `${lessonId}/${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from('lesson-images').upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  const { data, error: signedError } = await supabase.storage.from('lesson-images').createSignedUrl(path, 60 * 60)
  if (signedError) throw signedError
  return { path, url: data.signedUrl }
}

export async function signLessonImages(blocks: LessonBlock[]) {
  const paths = [...new Set(blocks.filter(block => block.block_type === 'image' && typeof block.content.path === 'string' && block.content.path).map(block => block.content.path as string))]
  const pairs = await Promise.all(paths.map(async path => {
    const { data, error } = await supabase.storage.from('lesson-images').createSignedUrl(path, 60 * 60)
    if (error) throw error
    return [path, data.signedUrl] as const
  }))
  return Object.fromEntries(pairs) as Record<string, string>
}

export function editorError(error: unknown) {
  const text = error instanceof Error ? error.message : 'Something went wrong. Please try again.'
  if (/row-level security|permission denied/i.test(text)) return 'You do not have permission to edit this lesson.'
  return text
}

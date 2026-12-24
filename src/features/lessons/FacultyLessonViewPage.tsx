import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, BookOpen, LoaderCircle } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { FacultySidebar } from '../faculty/components/FacultySidebar'
import { FacultyTopbar } from '../faculty/components/FacultyTopbar'
import { editorError, getLessonBlocks, getOwnedEditorLesson, signLessonImages } from './blockService'
import type { BlockContent, LessonBlock } from './editorTypes'

const readText = (content: BlockContent, key: string) => typeof content[key] === 'string' ? content[key] as string : ''

export function FacultyLessonViewPage() {
  const { lessonId } = useParams()
  const { profile } = useAuth()
  const [lesson, setLesson] = useState<Awaited<ReturnType<typeof getOwnedEditorLesson>>>(null)
  const [blocks, setBlocks] = useState<LessonBlock[]>([])
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!lessonId || !profile?.id) return
    setLoading(true)
    setError('')
    try {
      const current = await getOwnedEditorLesson(lessonId, profile.id)
      if (!current) {
        setLesson(null)
        setBlocks([])
        setError('This lesson could not be found or you do not have access to it.')
        return
      }
      const saved = await getLessonBlocks(lessonId)
      setLesson(current)
      setBlocks(saved)
      setImageUrls(await signLessonImages(saved))
    } catch (cause) {
      setError(editorError(cause))
    } finally {
      setLoading(false)
    }
  }, [lessonId, profile?.id])

  useEffect(() => { void load() }, [load])
  if (!lessonId) return <Navigate to="/faculty/subjects" replace />

  return <div className="min-h-screen bg-slate-50/80"><FacultySidebar/><div className="min-h-screen lg:pl-68"><FacultyTopbar/><main className="mx-auto max-w-[1100px] px-5 py-6 sm:px-8 lg:px-10">
    <Link to={lesson ? `/faculty/modules/${lesson.module_id}/lessons` : '/faculty/subjects'} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700"><ArrowLeft size={16}/>{lesson ? 'Back to lessons' : 'Back to subjects'}</Link>
    {loading ? <div className="grid min-h-64 place-items-center text-sm text-slate-500"><span className="inline-flex items-center gap-2"><LoaderCircle size={18} className="animate-spin"/>Loading lesson…</span></div> : error ? <p role="alert" className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : lesson && <>
      <div className="mt-5 border-b border-slate-200 pb-5"><p className="text-xs font-semibold uppercase tracking-[.15em] text-indigo-600">Coordinator lesson</p><p className="mt-2 text-sm text-slate-500">{lesson.subject_name} / {lesson.subject_code} / Module {lesson.module_number}: {lesson.module_title}</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{lesson.title}</h1>{lesson.description && <p className="mt-2 text-sm leading-6 text-slate-600">{lesson.description}</p>}<span className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${lesson.status === 'published' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{lesson.status === 'published' ? 'Published' : 'Draft'}</span></div>
      {blocks.length === 0 ? <div className="mt-7 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><BookOpen size={23} className="mx-auto text-indigo-500"/><p className="mt-3 text-sm text-slate-500">The Course Coordinator has not added lesson content yet.</p></div> : <article className="mx-auto mt-7 max-w-3xl space-y-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">{blocks.map(block => <ReadOnlyBlock key={block.id} block={block} imageUrls={imageUrls}/>)}</article>}
    </>}
    <p className="mt-8 text-center text-xs text-slate-400">SRIT LearnHub · CSM Department</p>
  </main></div></div>
}

function ReadOnlyBlock({ block, imageUrls }: { block: LessonBlock; imageUrls: Record<string, string> }) {
  const content = block.content
  if (block.block_type === 'heading') return <h2 className="text-2xl font-bold tracking-tight text-slate-900">{readText(content, 'text')}</h2>
  if (block.block_type === 'paragraph') return <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-700">{readText(content, 'text')}</p>
  if (block.block_type === 'code') return <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-sm leading-6 text-slate-100"><code>{readText(content, 'code')}</code></pre>
  if (block.block_type === 'note') return <aside className="rounded-xl border-l-4 border-indigo-500 bg-indigo-50 p-4"><p className="font-semibold text-indigo-950">{readText(content, 'title') || 'Note'}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-indigo-900">{readText(content, 'text')}</p></aside>
  if (block.block_type === 'diagram') return <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">{readText(content, 'source')}</pre>
  if (block.block_type === 'image') { const path = readText(content, 'path'); return path && imageUrls[path] ? <figure><img src={imageUrls[path]} alt={readText(content, 'alt')} className="max-h-[480px] rounded-xl object-contain"/>{readText(content, 'caption') && <figcaption className="mt-2 text-center text-sm text-slate-500">{readText(content, 'caption')}</figcaption>}</figure> : <p className="text-sm text-slate-500">Image unavailable.</p> }
  if (block.block_type === 'video') { const url = readText(content, 'url'); return url ? <a className="text-indigo-700 underline" href={url} target="_blank" rel="noreferrer">Open lesson video</a> : null }
  if (block.block_type === 'table') { const headers = Array.isArray(content.headers) ? content.headers as string[] : []; const rows = Array.isArray(content.rows) ? content.rows as string[][] : []; return <div className="overflow-x-auto"><table className="min-w-full border-collapse text-left text-sm"><thead><tr>{headers.map((header, index) => <th key={index} className="border border-slate-200 bg-slate-50 px-3 py-2 font-semibold">{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{headers.map((_, column) => <td key={column} className="border border-slate-200 px-3 py-2">{row[column]}</td>)}</tr>)}</tbody></table></div> }
  const choices = Array.isArray(content.choices) ? content.choices as string[] : []
  return <section className="rounded-xl border border-slate-200 p-4"><p className="font-semibold text-slate-900">{readText(content, 'question')}</p><div className="mt-3 space-y-2">{choices.map((choice, index) => <p key={index} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{String.fromCharCode(65 + index)}. {choice}</p>)}</div></section>
}

export type BlockType = 'heading' | 'paragraph' | 'code' | 'image' | 'note' | 'diagram' | 'video' | 'table' | 'quiz'
export type BlockContent = Record<string, unknown>
export type LessonBlock = { id: string; lesson_id: string; block_type: BlockType; content: BlockContent; display_order: number; created_at: string; updated_at: string }
export type EditorLesson = { id: string; title: string; description: string | null; status: 'draft' | 'published'; module_id: string; module_title: string; module_number: number; subject_id: string; subject_name: string; subject_code: string }
export const blockLabels: Record<BlockType, string> = { heading: 'Heading', paragraph: 'Text', code: 'Code snippet', image: 'Image', note: 'Information note', diagram: 'Diagram', video: 'Video embed', table: 'Table', quiz: 'Quiz content' }
export const defaultContent = (type: BlockType): BlockContent => ({
  heading: { text: '', level: 2 }, paragraph: { text: '' }, code: { code: '', language: 'typescript' }, image: { path: '', alt: '', caption: '' }, note: { title: '', text: '' }, diagram: { source: '' }, video: { url: '' }, table: { headers: ['Column 1', 'Column 2'], rows: [['', '']] }, quiz: { question: '', choices: ['', ''], correctAnswer: '' },
})[type]

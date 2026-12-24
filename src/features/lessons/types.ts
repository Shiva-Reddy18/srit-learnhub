export type LessonContext = { subject_id: string; subject_name: string; subject_code: string; module_id: string; module_title: string; module_number: number }
export type Lesson = { id: string; module_id: string; created_by: string; title: string; description: string | null; lesson_number: number; created_at: string; updated_at: string }
export type LessonInput = { title: string; description: string | null }

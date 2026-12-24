export type SubjectSummary = { id: string; name: string; code: string; description: string | null }
export type Module = { id: string; subject_id: string; created_by: string; title: string; description: string | null; module_number: number; created_at: string; updated_at: string }
export type ModuleInput = { title: string; description: string | null }

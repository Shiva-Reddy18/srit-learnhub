export type Subject = {
  id: string
  name: string
  code: string
  description: string | null
  department: string | null
  department_id: string | null
  is_active: boolean
  academic_year: string | null
  semester: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export type SubjectInput = Pick<Subject, 'name' | 'code' | 'description' | 'academic_year' | 'semester'>

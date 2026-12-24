import { supabase } from '../../services/supabase'

export type Department={id:string;name:string;code:string;is_active:boolean;created_at:string;updated_at:string}
export type DepartmentInput=Pick<Department,'name'|'code'>
export async function listDepartments(){const [departmentsResult,subjectsResult]=await Promise.all([supabase.from('departments').select('*').order('name'),supabase.from('subjects').select('department_id')]);if(departmentsResult.error)throw departmentsResult.error;if(subjectsResult.error)throw subjectsResult.error;const counts=new Map<string,number>();for(const subject of subjectsResult.data??[]){if(subject.department_id)counts.set(subject.department_id,(counts.get(subject.department_id)??0)+1)}return {departments:(departmentsResult.data??[]) as Department[],subjectCounts:counts}}
export async function createDepartment(input:DepartmentInput){const {error}=await supabase.from('departments').insert({...input,is_active:true});if(error)throw error}
export async function updateDepartment(id:string,input:DepartmentInput){const {error}=await supabase.from('departments').update(input).eq('id',id);if(error)throw error}
export async function setDepartmentActive(id:string,isActive:boolean){const {error}=await supabase.from('departments').update({is_active:isActive}).eq('id',id);if(error)throw error}
export function departmentError(error:unknown){const text=error instanceof Error?error.message:'The department operation failed.';if(/departments_normalized_name_unique|departments_code_key|duplicate key/i.test(text))return 'A department with this name or code already exists.';if(/row-level security|permission denied/i.test(text))return 'Only an active Admin can manage departments.';return text}

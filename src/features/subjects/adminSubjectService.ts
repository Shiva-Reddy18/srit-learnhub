import { supabase } from '../../services/supabase'
import type { Subject } from './types'
import type { Department } from '../departments/departmentService'

export type AdminSubject=Pick<Subject,'id'|'name'|'code'|'description'|'department'|'department_id'|'is_active'|'created_by'|'created_at'|'updated_at'>&{department_name:string|null}
export type BranchOffering={id:string;subject_id:string;branch:string;created_at:string}
export type TeachingFaculty={id:string;full_name:string;email:string;faculty_id:string|null}
export type SubjectFacultyAssignment={id:string;subject_id:string;faculty_id:string;academic_year:string;semester:string;is_active:boolean;created_at:string}
export type EligibleCoordinator={id:string;full_name:string;email:string;faculty_id:string|null}
export type SubjectCoordinatorAssignment={id:string;subject_id:string;coordinator_id:string;assigned_at:string;is_active:boolean}
export type AdminSubjectInput=Pick<AdminSubject,'name'|'code'|'description'|'department_id'|'department'>

export async function listAdminSubjects(){
  const [subjectResult,branchResult,departmentResult,facultyResult,assignmentResult,coordinatorResult,coordinatorAssignmentResult]=await Promise.all([supabase.from('subjects').select('*').order('name'),supabase.from('subject_branches').select('*').order('branch'),supabase.from('departments').select('*').order('name'),supabase.from('profiles').select('id,full_name,email,faculty_id').eq('role','faculty').eq('is_active',true).eq('faculty_verified',true).order('full_name'),supabase.from('subject_faculty_assignments').select('*').order('academic_year',{ascending:false}),supabase.from('profiles').select('id,full_name,email,faculty_id').eq('role','coordinator').eq('is_active',true).eq('faculty_verified',true).order('full_name'),supabase.from('subject_coordinators').select('*').order('assigned_at',{ascending:false})])
  if(subjectResult.error)throw subjectResult.error
  if(branchResult.error)throw branchResult.error
  if(departmentResult.error)throw departmentResult.error
  if(facultyResult.error)throw facultyResult.error
  if(assignmentResult.error)throw assignmentResult.error
  if(coordinatorResult.error)throw coordinatorResult.error
  if(coordinatorAssignmentResult.error)throw coordinatorAssignmentResult.error
  const departments=(departmentResult.data??[]) as Department[]
  const names=new Map(departments.map(department=>[department.id,department.name]))
  const subjects=((subjectResult.data??[]) as AdminSubject[]).map(subject=>({...subject,department_name:names.get(subject.department_id??'')??subject.department??null}))
  return {subjects,branches:(branchResult.data??[]) as BranchOffering[],departments,faculty:(facultyResult.data??[]) as TeachingFaculty[],assignments:(assignmentResult.data??[]) as SubjectFacultyAssignment[],coordinators:(coordinatorResult.data??[]) as EligibleCoordinator[],coordinatorAssignments:(coordinatorAssignmentResult.data??[]) as SubjectCoordinatorAssignment[]}
}
export async function createAdminSubject(input:AdminSubjectInput,adminId:string){const {error}=await supabase.from('subjects').insert({...input,created_by:adminId,is_active:true});if(error)throw error}
export async function updateAdminSubject(id:string,input:AdminSubjectInput){const {error}=await supabase.from('subjects').update(input).eq('id',id);if(error)throw error}
export async function setSubjectActive(id:string,isActive:boolean){const {error}=await supabase.from('subjects').update({is_active:isActive}).eq('id',id);if(error)throw error}
export async function addSubjectBranch(subjectId:string,branch:string){const {error}=await supabase.from('subject_branches').insert({subject_id:subjectId,branch:branch.trim()});if(error)throw error}
export async function removeSubjectBranch(id:string){const {error}=await supabase.from('subject_branches').delete().eq('id',id);if(error)throw error}
export async function assignTeachingFaculty(subjectId:string,facultyId:string,academicYear:string,semester:string){const {error}=await supabase.from('subject_faculty_assignments').upsert({subject_id:subjectId,faculty_id:facultyId,academic_year:academicYear,semester,is_active:true},{onConflict:'subject_id,faculty_id,academic_year,semester'});if(error)throw error}
export async function setTeachingAssignmentActive(id:string,isActive:boolean){const {error}=await supabase.from('subject_faculty_assignments').update({is_active:isActive}).eq('id',id);if(error)throw error}
export async function assignSubjectCoordinator(subjectId:string,coordinatorId:string){const {data:active,error:readError}=await supabase.from('subject_coordinators').select('id').eq('subject_id',subjectId).eq('is_active',true).maybeSingle();if(readError)throw readError;if(active?.id){const {error}=await supabase.from('subject_coordinators').update({is_active:false}).eq('id',active.id);if(error)throw error}const {error}=await supabase.from('subject_coordinators').insert({subject_id:subjectId,coordinator_id:coordinatorId,is_active:true});if(error)throw error}
export async function removeSubjectCoordinator(id:string){const {error}=await supabase.from('subject_coordinators').update({is_active:false}).eq('id',id);if(error)throw error}
export function adminSubjectError(error:unknown){const text=error instanceof Error?error.message:'The subject operation failed.';if(/subjects_normalized_code_unique|subjects_code_key|duplicate key/i.test(text))return 'A subject with this code already exists. Subject codes are unique across all branch offerings.';if(/subject_branches_subject_branch_unique/i.test(text))return 'This branch is already mapped to the subject.';if(/subject_faculty_assignments_subject_faculty_term_unique|duplicate key/i.test(text))return 'This faculty member is already assigned for the selected academic year and semester.';if(/subject_coordinators_one_active_per_subject|duplicate key/i.test(text))return 'This subject already has an active coordinator. Refresh and try again.';if(/row-level security|permission denied/i.test(text))return 'Only an active Admin can manage subjects, branch offerings and assignments.';return text}

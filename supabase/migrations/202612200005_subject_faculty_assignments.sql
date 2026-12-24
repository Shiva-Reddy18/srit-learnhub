-- Teaching faculty assignments are scoped to a subject and academic term.
-- Historical rows are retained by deactivating assignments instead of deleting them.
create table if not exists public.subject_faculty_assignments (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  faculty_id uuid not null references public.profiles(id) on delete restrict,
  academic_year text not null check (
    length(trim(academic_year)) between 4 and 20 and academic_year = trim(academic_year)
  ),
  semester text not null check (
    length(trim(semester)) between 1 and 32 and semester = trim(semester)
  ),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint subject_faculty_assignments_subject_faculty_term_unique
    unique (subject_id, faculty_id, academic_year, semester)
);

create index if not exists subject_faculty_assignments_subject_term_idx
  on public.subject_faculty_assignments(subject_id, academic_year, semester);
create index if not exists subject_faculty_assignments_faculty_term_idx
  on public.subject_faculty_assignments(faculty_id, academic_year, semester);

create or replace function public.prevent_subject_faculty_assignment_identity_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.subject_id is distinct from old.subject_id
    or new.faculty_id is distinct from old.faculty_id
    or new.academic_year is distinct from old.academic_year
    or new.semester is distinct from old.semester then
    raise exception 'Subject faculty assignment identity fields cannot be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists subject_faculty_assignment_identity_immutable
  on public.subject_faculty_assignments;
create trigger subject_faculty_assignment_identity_immutable
  before update on public.subject_faculty_assignments
  for each row
  execute function public.prevent_subject_faculty_assignment_identity_changes();

alter table public.subject_faculty_assignments enable row level security;
revoke all on public.subject_faculty_assignments from anon;
grant select, insert, update on public.subject_faculty_assignments to authenticated;

drop policy if exists "Admins can view subject faculty assignments" on public.subject_faculty_assignments;
create policy "Admins can view subject faculty assignments"
  on public.subject_faculty_assignments
  for select to authenticated
  using (public.is_active_admin());

drop policy if exists "Admins can create subject faculty assignments" on public.subject_faculty_assignments;
create policy "Admins can create subject faculty assignments"
  on public.subject_faculty_assignments
  for insert to authenticated
  with check (
    public.is_active_admin()
    and exists (
      select 1
      from public.profiles faculty
      where faculty.id = subject_faculty_assignments.faculty_id
        and faculty.role = 'faculty'
        and faculty.is_active = true
        and faculty.faculty_verified = true
    )
  );

drop policy if exists "Admins can update subject faculty assignments" on public.subject_faculty_assignments;
create policy "Admins can update subject faculty assignments"
  on public.subject_faculty_assignments
  for update to authenticated
  using (public.is_active_admin())
  with check (
    public.is_active_admin()
    and (
      is_active = false
      or exists (
        select 1
        from public.profiles faculty
        where faculty.id = subject_faculty_assignments.faculty_id
          and faculty.role = 'faculty'
          and faculty.is_active = true
          and faculty.faculty_verified = true
      )
    )
  );

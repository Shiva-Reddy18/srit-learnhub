-- HOD management: canonical profile departments and department-scoped access.
-- Additive migration. Run HOD_DATA_PREFLIGHT.sql first and resolve every
-- profile reported by its first query before applying this migration.

alter table public.profiles add column if not exists department_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_department_id_fkey'
  ) then
    alter table public.profiles add constraint profiles_department_id_fkey
      foreign key (department_id) references public.departments(id) on delete restrict;
  end if;
end;
$$;

-- Backfill only unambiguous exact matches to an existing canonical name or code.
update public.profiles p
set department_id = (
  select min(d.id::text)::uuid
  from public.departments d
  where lower(trim(p.department)) = lower(trim(d.name))
     or lower(trim(p.department)) = lower(trim(d.code))
  having count(distinct d.id) = 1
) 
where p.department_id is null and nullif(trim(p.department), '') is not null;

do $$
declare unresolved text;
begin
  select string_agg(format('%s [%s] (%s, %s)', p.id, p.email, p.role, coalesce(p.department, 'no legacy department')), '; ')
    into unresolved
  from public.profiles p
  where p.role in ('hod', 'coordinator', 'faculty', 'student') and p.department_id is null;
  if unresolved is not null then
    raise exception 'HOD migration stopped: assign canonical department_id values to these profiles before retrying: %', unresolved;
  end if;
end;
$$;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'hod', 'coordinator', 'faculty', 'student'));
alter table public.profiles drop constraint if exists profile_role_identifier;
alter table public.profiles add constraint profile_role_identifier check (
  (role = 'student' and roll_number is not null and faculty_id is null and faculty_verified = false and department_id is not null)
  or (role in ('hod', 'coordinator', 'faculty') and faculty_id is not null and roll_number is null and department_id is not null)
  or (role = 'admin' and faculty_id is null and roll_number is null and faculty_verified = false and department_id is null)
);

create index if not exists profiles_department_role_idx on public.profiles(department_id, role);

-- Reject new profile assignments into inactive departments while preserving
-- existing links when a department is deactivated later.
create or replace function public.require_active_department_for_new_assignment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.department_id is not null and (
    tg_op = 'INSERT' or new.department_id is distinct from old.department_id
  ) and not exists (
    select 1 from public.departments d where d.id = new.department_id and d.is_active = true
  ) then
    raise exception 'New profile assignments require an active department';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_require_active_department on public.profiles;
create trigger profiles_require_active_department
  before insert or update of department_id on public.profiles
  for each row execute function public.require_active_department_for_new_assignment();

create or replace function public.require_active_department_for_subject_assignment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.department_id is not null and (
    tg_op = 'INSERT' or new.department_id is distinct from old.department_id
  ) and not exists (
    select 1 from public.departments d where d.id = new.department_id and d.is_active = true
  ) then
    raise exception 'New subject assignments require an active department';
  end if;
  return new;
end;
$$;
drop trigger if exists subjects_require_active_department on public.subjects;
create trigger subjects_require_active_department
  before insert or update of department_id on public.subjects
  for each row execute function public.require_active_department_for_subject_assignment();

create or replace function public.require_active_department_for_faculty_assignment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.is_active and (
    tg_op = 'INSERT' or new.is_active is distinct from old.is_active
    or new.subject_id is distinct from old.subject_id or new.faculty_id is distinct from old.faculty_id
  ) and not exists (
    select 1 from public.subjects s
    left join public.departments d on d.id = s.department_id
    where s.id = new.subject_id and (s.department_id is null or d.is_active = true)
  ) then
    raise exception 'New teaching assignments require a subject in an active department';
  end if;
  return new;
end;
$$;
drop trigger if exists subject_faculty_assignments_require_active_department on public.subject_faculty_assignments;
create trigger subject_faculty_assignments_require_active_department
  before insert or update on public.subject_faculty_assignments
  for each row execute function public.require_active_department_for_faculty_assignment();

create or replace function public.require_active_department_for_coordinator_assignment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.is_active and (
    tg_op = 'INSERT' or new.is_active is distinct from old.is_active
    or new.subject_id is distinct from old.subject_id or new.coordinator_id is distinct from old.coordinator_id
  ) and not exists (
    select 1 from public.subjects s
    left join public.departments d on d.id = s.department_id
    where s.id = new.subject_id and (s.department_id is null or d.is_active = true)
  ) then
    raise exception 'New Course Coordinator assignments require a subject in an active department';
  end if;
  return new;
end;
$$;
drop trigger if exists subject_coordinators_require_active_department on public.subject_coordinators;
create trigger subject_coordinators_require_active_department
  before insert or update on public.subject_coordinators
  for each row execute function public.require_active_department_for_coordinator_assignment();

create or replace function public.prevent_profile_privilege_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' and (
    new.id is distinct from old.id or new.email is distinct from old.email
    or new.role is distinct from old.role or new.roll_number is distinct from old.roll_number
    or new.faculty_id is distinct from old.faculty_id or new.branch is distinct from old.branch
    or new.academic_year is distinct from old.academic_year or new.semester is distinct from old.semester
    or new.department is distinct from old.department or new.department_id is distinct from old.department_id
    or new.is_active is distinct from old.is_active or new.faculty_verified is distinct from old.faculty_verified
  ) then
    raise exception 'Profile identity and authorization fields cannot be changed by users';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.hod_department_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select p.department_id from public.profiles p
  where p.id = (select auth.uid()) and p.role = 'hod' and p.is_active = true limit 1;
$$;
revoke all on function public.hod_department_id() from public, anon;
grant execute on function public.hod_department_id() to authenticated;

create or replace function public.is_active_hod()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'hod' and p.is_active = true
  );
$$;
revoke all on function public.is_active_hod() from public, anon;
grant execute on function public.is_active_hod() to authenticated;

drop policy if exists "HODs can view department students" on public.profiles;
create policy "HODs can view department students" on public.profiles
  for select to authenticated
  using (public.is_active_hod() and role = 'student' and department_id = public.hod_department_id());

drop policy if exists "HODs can view department subjects" on public.subjects;
create policy "HODs can view department subjects" on public.subjects
  for select to authenticated
  using (public.is_active_hod() and department_id = public.hod_department_id());

-- Do not expose the department catalog across HOD boundaries. Existing
-- non-HOD active-user catalog visibility and Admin policies remain intact.
drop policy if exists "Active users can view active departments" on public.departments;
create policy "Active users can view active departments" on public.departments
  for select to authenticated
  using (
    public.is_active_user()
    and (
      (coalesce((select p.role from public.profiles p where p.id = (select auth.uid())), '') = 'hod'
        and id = public.hod_department_id())
      or (is_active = true and coalesce((select p.role from public.profiles p where p.id = (select auth.uid())), '') <> 'hod')
    )
  );

-- Only the trusted Edge Function provisions profiles. It derives HOD-owned
-- Student departments itself and supplies the resulting canonical ID here.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  selected_role text := new.raw_user_meta_data ->> 'role';
  selected_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  selected_roll text := nullif(trim(new.raw_user_meta_data ->> 'roll_number'), '');
  selected_faculty text := nullif(trim(new.raw_user_meta_data ->> 'faculty_id'), '');
  selected_department_id uuid;
  selected_department text;
begin
  if (new.raw_app_meta_data ->> 'srit_provisioned_by') is distinct from 'admin-management' then
    return new;
  end if;
  begin
    selected_department_id := nullif(trim(new.raw_user_meta_data ->> 'department_id'), '')::uuid;
  exception when invalid_text_representation then
    raise exception 'Canonical department ID is invalid';
  end;
  if selected_role is null or selected_role not in ('student', 'faculty', 'coordinator', 'hod') then
    raise exception 'Institutional role is invalid';
  end if;
  if selected_name = '' or length(selected_name) > 120 then
    raise exception 'Valid name is required';
  end if;
  if selected_role = 'student' and (selected_roll is null or selected_faculty is not null) then
    raise exception 'Student roll number is required';
  end if;
  if selected_role in ('faculty', 'coordinator', 'hod') and (selected_faculty is null or selected_roll is not null) then
    raise exception 'A unique faculty ID is required';
  end if;
  if selected_department_id is null then
    raise exception 'A canonical department is required';
  end if;
  select d.name into selected_department
  from public.departments d where d.id = selected_department_id and d.is_active = true;
  if selected_department is null then
    raise exception 'The selected department does not exist or is inactive';
  end if;
  insert into public.profiles (id, full_name, email, role, roll_number, faculty_id, faculty_verified, branch, academic_year, semester, department, department_id, is_active)
  values (new.id, selected_name, new.email, selected_role, selected_roll, selected_faculty,
    selected_role in ('faculty', 'coordinator', 'hod'),
    nullif(trim(new.raw_user_meta_data ->> 'branch'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'academic_year'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'semester'), ''),
    selected_department, selected_department_id, true);
  return new;
end;
$$;

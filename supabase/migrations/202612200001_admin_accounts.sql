-- Institutional roles and Admin-only account management foundation.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles drop constraint if exists profile_role_identifier;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'coordinator', 'faculty', 'student'));
alter table public.profiles add constraint profile_role_identifier check (
  (role = 'student' and roll_number is not null and faculty_id is null and faculty_verified = false)
  or (role in ('faculty','coordinator') and faculty_id is not null and roll_number is null)
  or (role = 'admin' and faculty_id is null and roll_number is null and faculty_verified = false)
);

alter table public.profiles add column if not exists branch text;
alter table public.profiles add column if not exists academic_year text;
alter table public.profiles add column if not exists semester text;
alter table public.profiles add column if not exists department text;
alter table public.profiles add column if not exists is_active boolean not null default true;

create unique index if not exists profiles_faculty_id_unique on public.profiles(faculty_id) where faculty_id is not null;
create unique index if not exists profiles_roll_number_unique on public.profiles(roll_number) where roll_number is not null;

create or replace function public.prevent_profile_privilege_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' and (
    new.id is distinct from old.id
    or new.email is distinct from old.email
    or new.role is distinct from old.role
    or new.roll_number is distinct from old.roll_number
    or new.faculty_id is distinct from old.faculty_id
    or new.branch is distinct from old.branch
    or new.academic_year is distinct from old.academic_year
    or new.semester is distinct from old.semester
    or new.department is distinct from old.department
    or new.is_active is distinct from old.is_active
    or new.faculty_verified is distinct from old.faculty_verified
  ) then
    raise exception 'Profile identity and authorization fields cannot be changed by users';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Browser signup cannot assign roles. Trusted Edge Function creates auth users
-- with this server-only app_metadata marker; public signups get no profile.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  selected_role text := new.raw_user_meta_data ->> 'role';
  selected_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  selected_roll text := nullif(trim(new.raw_user_meta_data ->> 'roll_number'), '');
  selected_faculty text := nullif(trim(new.raw_user_meta_data ->> 'faculty_id'), '');
begin
  if (new.raw_app_meta_data ->> 'srit_provisioned_by') is distinct from 'admin-management' then
    return new;
  end if;
  if selected_role is null then
    raise exception 'Institutional role is required';
  end if;
  if selected_role not in ('student', 'faculty', 'coordinator') then
    raise exception 'Institutional role must be student, faculty, or coordinator';
  end if;
  if selected_name = '' or length(selected_name) > 120 then
    raise exception 'Valid name is required';
  end if;
  if selected_role = 'student' and (selected_roll is null or selected_faculty is not null) then
    raise exception 'Student roll number is required';
  end if;
  if selected_role in ('faculty','coordinator') and (selected_faculty is null or selected_roll is not null) then
    raise exception 'Faculty ID is required';
  end if;
  insert into public.profiles (id, full_name, email, role, roll_number, faculty_id, faculty_verified, branch, academic_year, semester, department, is_active)
  values (new.id, selected_name, new.email, selected_role, selected_roll, selected_faculty,
    selected_role in ('faculty', 'coordinator'),
    nullif(trim(new.raw_user_meta_data ->> 'branch'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'academic_year'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'semester'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'department'), ''), true);
  return new;
end;
$$;

create or replace function public.is_active_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active = true
  );
$$;
revoke all on function public.is_active_admin() from public, anon;
grant execute on function public.is_active_admin() to authenticated;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active = true);
$$;
revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated;

-- Restrictive policies combine with existing RLS, so a deactivated user's
-- still-unexpired JWT cannot continue reading or changing protected data.
drop policy if exists "Active users only profiles" on public.profiles;
create policy "Active users only profiles" on public.profiles as restrictive
  for all to authenticated using (public.is_active_user()) with check (public.is_active_user());
drop policy if exists "Active users only subjects" on public.subjects;
create policy "Active users only subjects" on public.subjects as restrictive
  for all to authenticated using (public.is_active_user()) with check (public.is_active_user());
drop policy if exists "Active users only modules" on public.modules;
create policy "Active users only modules" on public.modules as restrictive
  for all to authenticated using (public.is_active_user()) with check (public.is_active_user());
drop policy if exists "Active users only lessons" on public.lessons;
create policy "Active users only lessons" on public.lessons as restrictive
  for all to authenticated using (public.is_active_user()) with check (public.is_active_user());
drop policy if exists "Active users only lesson blocks" on public.lesson_blocks;
create policy "Active users only lesson blocks" on public.lesson_blocks as restrictive
  for all to authenticated using (public.is_active_user()) with check (public.is_active_user());
drop policy if exists "Active users only lesson images" on storage.objects;
create policy "Active users only lesson images" on storage.objects as restrictive
  for all to authenticated using (public.is_active_user()) with check (public.is_active_user());

drop policy if exists "Admins can view all profiles" on public.profiles;
create policy "Admins can view all profiles" on public.profiles
  for select to authenticated using (public.is_active_admin());

-- Admin overview can count real subjects; subject writes remain governed by
-- existing verified-faculty ownership policies.
drop policy if exists "Admins can view subjects for overview" on public.subjects;
create policy "Admins can view subjects for overview" on public.subjects
  for select to authenticated using (public.is_active_admin());

-- First Admin bootstrap (manual, once):
-- 1) In Supabase Dashboard > Authentication > Users, invite/create the trusted
--    initial Admin email. Do not put any password in application code/logs.
-- 2) Run the statement below in SQL Editor after replacing email/name. The auth
--    trigger intentionally creates no profile without the server-only marker.
-- 3) Admin signs in using the Dashboard invitation/password setup email.
-- insert into public.profiles (id, full_name, email, role, faculty_verified, is_active)
-- select id, 'Trusted Admin Name', email, 'admin', false, true
-- from auth.users where lower(email) = lower('admin@srit.example')
-- on conflict (id) do update set full_name = excluded.full_name, role = 'admin', is_active = true;
-- This SQL Editor-only step is the trusted bootstrap; never expose it in the app.

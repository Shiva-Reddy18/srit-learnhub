-- SRIT LearnHub account profiles. Run with Supabase CLI or paste into SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  email text not null,
  role text not null check (role in ('student', 'faculty')),
  roll_number text unique,
  faculty_id text unique,
  faculty_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_role_identifier check (
    (role = 'student' and roll_number is not null and faculty_id is null and faculty_verified = false)
    or (role = 'faculty' and faculty_id is not null and roll_number is null)
  )
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;

create policy "Users can view their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
-- No direct client inserts: the trusted auth trigger below creates the row.
create policy "Users can update their own name only" on public.profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.prevent_profile_privilege_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id
    or new.email is distinct from old.email
    or new.role is distinct from old.role
    or new.roll_number is distinct from old.roll_number
    or new.faculty_id is distinct from old.faculty_id
    or new.faculty_verified is distinct from old.faculty_verified then
    raise exception 'Profile identity and authorization fields cannot be changed by users';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_protect_identity
  before update on public.profiles
  for each row execute function public.prevent_profile_privilege_changes();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  selected_role text := new.raw_user_meta_data ->> 'role';
  selected_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  selected_roll text := nullif(trim(new.raw_user_meta_data ->> 'roll_number'), '');
  selected_faculty text := nullif(trim(new.raw_user_meta_data ->> 'faculty_id'), '');
begin
  if selected_role not in ('student', 'faculty') or selected_name = '' or length(selected_name) > 120 then
    raise exception 'Valid name and role are required';
  end if;
  if (selected_role = 'student' and (selected_roll is null or selected_faculty is not null))
    or (selected_role = 'faculty' and (selected_faculty is null or selected_roll is not null)) then
    raise exception 'A valid role-specific identifier is required';
  end if;
  insert into public.profiles (id, full_name, email, role, roll_number, faculty_id, faculty_verified)
  values (new.id, selected_name, new.email, selected_role, selected_roll, selected_faculty, false);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();



-- Faculty-owned subjects. Apply after 202612170001_profiles_auth.sql.
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  code text not null unique check (length(trim(code)) between 1 and 32),
  description text,
  academic_year text,
  semester text,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subjects_created_by_idx on public.subjects(created_by);
alter table public.subjects enable row level security;
revoke all on public.subjects from anon;
grant select, insert, update, delete on public.subjects to authenticated;

drop policy if exists "Verified faculty can view own subjects" on public.subjects;
create policy "Verified faculty can view own subjects" on public.subjects
  for select to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can create own subjects" on public.subjects;
create policy "Verified faculty can create own subjects" on public.subjects
  for insert to authenticated with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can update own subjects" on public.subjects;
create policy "Verified faculty can update own subjects" on public.subjects
  for update to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  ) with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can delete own subjects" on public.subjects;
create policy "Verified faculty can delete own subjects" on public.subjects
  for delete to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

create or replace function public.set_subject_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists subjects_updated_at on public.subjects;
create trigger subjects_updated_at before update on public.subjects
  for each row execute function public.set_subject_updated_at();

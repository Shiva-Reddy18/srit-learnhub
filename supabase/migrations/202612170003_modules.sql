-- Reusable faculty-owned modules. Apply after 202612170002_subjects.sql.
create table if not exists public.modules (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  description text,
  module_number integer not null check (module_number > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint modules_subject_number_unique unique (subject_id, module_number)
);

create index if not exists modules_subject_id_idx on public.modules(subject_id);
alter table public.modules enable row level security;
revoke all on public.modules from anon;
grant select, insert, update, delete on public.modules to authenticated;

drop policy if exists "Verified faculty can view modules in own subjects" on public.modules;
create policy "Verified faculty can view modules in own subjects" on public.modules
  for select to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.subjects s
      join public.profiles p on p.id = s.created_by
      where s.id = modules.subject_id and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can create modules in own subjects" on public.modules;
create policy "Verified faculty can create modules in own subjects" on public.modules
  for insert to authenticated with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.subjects s
      join public.profiles p on p.id = s.created_by
      where s.id = modules.subject_id and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can update modules in own subjects" on public.modules;
create policy "Verified faculty can update modules in own subjects" on public.modules
  for update to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.subjects s
      join public.profiles p on p.id = s.created_by
      where s.id = modules.subject_id and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  ) with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.subjects s
      join public.profiles p on p.id = s.created_by
      where s.id = modules.subject_id and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can delete modules in own subjects" on public.modules;
create policy "Verified faculty can delete modules in own subjects" on public.modules
  for delete to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.subjects s
      join public.profiles p on p.id = s.created_by
      where s.id = modules.subject_id and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

create or replace function public.set_module_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists modules_updated_at on public.modules;
create trigger modules_updated_at before update on public.modules
  for each row execute function public.set_module_updated_at();

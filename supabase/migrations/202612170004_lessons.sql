-- Faculty-owned lessons. Apply after 202612170003_modules.sql.
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  description text,
  lesson_number integer not null check (lesson_number > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lessons_module_number_unique unique (module_id, lesson_number)
);

create index if not exists lessons_module_id_idx on public.lessons(module_id);
alter table public.lessons enable row level security;
revoke all on public.lessons from anon;
grant select, insert, update, delete on public.lessons to authenticated;

drop policy if exists "Verified faculty can view lessons in own subjects" on public.lessons;
create policy "Verified faculty can view lessons in own subjects" on public.lessons
  for select to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.modules m
      join public.subjects s on s.id = m.subject_id
      join public.profiles p on p.id = s.created_by
      where m.id = lessons.module_id and m.created_by = (select auth.uid())
        and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can create lessons in own subjects" on public.lessons;
create policy "Verified faculty can create lessons in own subjects" on public.lessons
  for insert to authenticated with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.modules m
      join public.subjects s on s.id = m.subject_id
      join public.profiles p on p.id = s.created_by
      where m.id = lessons.module_id and m.created_by = (select auth.uid())
        and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can update lessons in own subjects" on public.lessons;
create policy "Verified faculty can update lessons in own subjects" on public.lessons
  for update to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.modules m
      join public.subjects s on s.id = m.subject_id
      join public.profiles p on p.id = s.created_by
      where m.id = lessons.module_id and m.created_by = (select auth.uid())
        and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  ) with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.modules m
      join public.subjects s on s.id = m.subject_id
      join public.profiles p on p.id = s.created_by
      where m.id = lessons.module_id and m.created_by = (select auth.uid())
        and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

drop policy if exists "Verified faculty can delete lessons in own subjects" on public.lessons;
create policy "Verified faculty can delete lessons in own subjects" on public.lessons
  for delete to authenticated using (
    created_by = (select auth.uid()) and exists (
      select 1 from public.modules m
      join public.subjects s on s.id = m.subject_id
      join public.profiles p on p.id = s.created_by
      where m.id = lessons.module_id and m.created_by = (select auth.uid())
        and s.created_by = (select auth.uid())
        and p.role = 'faculty' and p.faculty_verified = true
    )
  );

create or replace function public.set_lesson_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists lessons_updated_at on public.lessons;
create trigger lessons_updated_at before update on public.lessons
  for each row execute function public.set_lesson_updated_at();

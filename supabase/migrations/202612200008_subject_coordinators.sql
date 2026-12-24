-- Course Coordinator assignments are separate from teaching faculty assignments.
create table if not exists public.subject_coordinators (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  coordinator_id uuid not null references public.profiles(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  is_active boolean not null default true
);

-- Keep history, while enforcing at most one current coordinator per subject.
create unique index if not exists subject_coordinators_one_active_per_subject
  on public.subject_coordinators(subject_id)
  where is_active = true;
create index if not exists subject_coordinators_coordinator_active_idx
  on public.subject_coordinators(coordinator_id, subject_id)
  where is_active = true;

create or replace function public.prevent_subject_coordinator_history_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.subject_id is distinct from old.subject_id
    or new.coordinator_id is distinct from old.coordinator_id
    or new.assigned_at is distinct from old.assigned_at then
    raise exception 'Coordinator assignment history cannot be changed; deactivate and create a new assignment'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists subject_coordinator_history_immutable on public.subject_coordinators;
create trigger subject_coordinator_history_immutable
  before update on public.subject_coordinators
  for each row execute function public.prevent_subject_coordinator_history_changes();

create or replace function public.is_active_verified_coordinator()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles coordinator
    where coordinator.id = (select auth.uid())
      and coordinator.role = 'coordinator'
      and coordinator.is_active = true
      and coordinator.faculty_verified = true
  );
$$;
revoke all on function public.is_active_verified_coordinator() from public, anon;
grant execute on function public.is_active_verified_coordinator() to authenticated;

alter table public.subject_coordinators enable row level security;
revoke all on public.subject_coordinators from anon;
grant select, insert, update on public.subject_coordinators to authenticated;

drop policy if exists "Admins can view subject coordinators" on public.subject_coordinators;
create policy "Admins can view subject coordinators"
  on public.subject_coordinators
  for select to authenticated
  using (public.is_active_admin());

drop policy if exists "Admins can assign subject coordinators" on public.subject_coordinators;
create policy "Admins can assign subject coordinators"
  on public.subject_coordinators
  for insert to authenticated
  with check (
    public.is_active_admin()
    and exists (
      select 1 from public.profiles coordinator
      where coordinator.id = subject_coordinators.coordinator_id
        and coordinator.role = 'coordinator'
        and coordinator.is_active = true
        and coordinator.faculty_verified = true
    )
  );

drop policy if exists "Admins can update subject coordinators" on public.subject_coordinators;
create policy "Admins can update subject coordinators"
  on public.subject_coordinators
  for update to authenticated
  using (public.is_active_admin())
  with check (
    public.is_active_admin()
    and (
      is_active = false
      or exists (
        select 1 from public.profiles coordinator
        where coordinator.id = subject_coordinators.coordinator_id
          and coordinator.role = 'coordinator'
          and coordinator.is_active = true
          and coordinator.faculty_verified = true
      )
    )
  );

drop policy if exists "Coordinators can view own active assignments" on public.subject_coordinators;
create policy "Coordinators can view own active assignments"
  on public.subject_coordinators
  for select to authenticated
  using (
    coordinator_id = (select auth.uid())
    and is_active = true
    and public.is_active_verified_coordinator()
  );

-- Coordinators can read assigned subjects. Existing Admin and faculty policies remain.
drop policy if exists "Assigned coordinators can view subjects" on public.subjects;
create policy "Assigned coordinators can view subjects"
  on public.subjects
  for select to authenticated
  using (
    exists (
      select 1 from public.subject_coordinators assignment
      where assignment.subject_id = subjects.id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );

-- Module access is based on the parent subject assignment, never created_by alone.
drop policy if exists "Assigned coordinators can view modules" on public.modules;
create policy "Assigned coordinators can view modules"
  on public.modules for select to authenticated using (
    exists (
      select 1 from public.subject_coordinators assignment
      where assignment.subject_id = modules.subject_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can create modules" on public.modules;
create policy "Assigned coordinators can create modules"
  on public.modules for insert to authenticated with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.subject_coordinators assignment
      where assignment.subject_id = modules.subject_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can update modules" on public.modules;
create policy "Assigned coordinators can update modules"
  on public.modules for update to authenticated using (
    exists (
      select 1 from public.subject_coordinators assignment
      where assignment.subject_id = modules.subject_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  ) with check (
    exists (
      select 1 from public.subject_coordinators assignment
      where assignment.subject_id = modules.subject_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can delete modules" on public.modules;
create policy "Assigned coordinators can delete modules"
  on public.modules for delete to authenticated using (
    exists (
      select 1 from public.subject_coordinators assignment
      where assignment.subject_id = modules.subject_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );

-- Lesson access follows the parent module's subject assignment.
drop policy if exists "Assigned coordinators can view lessons" on public.lessons;
create policy "Assigned coordinators can view lessons"
  on public.lessons for select to authenticated using (
    exists (
      select 1 from public.modules module
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where module.id = lessons.module_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can create lessons" on public.lessons;
create policy "Assigned coordinators can create lessons"
  on public.lessons for insert to authenticated with check (
    created_by = (select auth.uid()) and exists (
      select 1 from public.modules module
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where module.id = lessons.module_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can update lessons" on public.lessons;
create policy "Assigned coordinators can update lessons"
  on public.lessons for update to authenticated using (
    exists (
      select 1 from public.modules module
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where module.id = lessons.module_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  ) with check (
    exists (
      select 1 from public.modules module
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where module.id = lessons.module_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can delete lessons" on public.lessons;
create policy "Assigned coordinators can delete lessons"
  on public.lessons for delete to authenticated using (
    exists (
      select 1 from public.modules module
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where module.id = lessons.module_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );

-- Lesson blocks inherit access through lesson -> module -> assigned subject.
drop policy if exists "Assigned coordinators can view lesson blocks" on public.lesson_blocks;
create policy "Assigned coordinators can view lesson blocks"
  on public.lesson_blocks for select to authenticated using (
    exists (
      select 1 from public.lessons lesson
      join public.modules module on module.id = lesson.module_id
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where lesson.id = lesson_blocks.lesson_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can create lesson blocks" on public.lesson_blocks;
create policy "Assigned coordinators can create lesson blocks"
  on public.lesson_blocks for insert to authenticated with check (
    exists (
      select 1 from public.lessons lesson
      join public.modules module on module.id = lesson.module_id
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where lesson.id = lesson_blocks.lesson_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can update lesson blocks" on public.lesson_blocks;
create policy "Assigned coordinators can update lesson blocks"
  on public.lesson_blocks for update to authenticated using (
    exists (
      select 1 from public.lessons lesson
      join public.modules module on module.id = lesson.module_id
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where lesson.id = lesson_blocks.lesson_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  ) with check (
    exists (
      select 1 from public.lessons lesson
      join public.modules module on module.id = lesson.module_id
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where lesson.id = lesson_blocks.lesson_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );
drop policy if exists "Assigned coordinators can delete lesson blocks" on public.lesson_blocks;
create policy "Assigned coordinators can delete lesson blocks"
  on public.lesson_blocks for delete to authenticated using (
    exists (
      select 1 from public.lessons lesson
      join public.modules module on module.id = lesson.module_id
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where lesson.id = lesson_blocks.lesson_id
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );

-- Coordinators may upload/read/delete images belonging to lessons in assigned subjects.
drop policy if exists "Assigned coordinators can manage assigned lesson images" on storage.objects;
create policy "Assigned coordinators can manage assigned lesson images"
  on storage.objects for all to authenticated using (
    bucket_id = 'lesson-images' and exists (
      select 1 from public.lessons lesson
      join public.modules module on module.id = lesson.module_id
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where lesson.id::text = split_part(name, '/', 1)
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  ) with check (
    bucket_id = 'lesson-images' and exists (
      select 1 from public.lessons lesson
      join public.modules module on module.id = lesson.module_id
      join public.subject_coordinators assignment on assignment.subject_id = module.subject_id
      where lesson.id::text = split_part(name, '/', 1)
        and assignment.coordinator_id = (select auth.uid())
        and assignment.is_active = true
    ) and public.is_active_verified_coordinator()
  );

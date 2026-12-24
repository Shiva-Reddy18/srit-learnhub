-- Block editor data and publication state. Apply after 202612170004_lessons.sql.
alter table public.lessons
  add column if not exists status text not null default 'draft'
    check (status in ('draft', 'published'));

create table if not exists public.lesson_blocks (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  block_type text not null check (block_type in ('heading', 'paragraph', 'code', 'image', 'note', 'diagram', 'video', 'table', 'quiz')),
  content jsonb not null default '{}'::jsonb,
  display_order integer not null check (display_order > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lesson_blocks_order_unique unique (lesson_id, display_order)
);

create index if not exists lesson_blocks_lesson_id_idx on public.lesson_blocks(lesson_id);
alter table public.lesson_blocks enable row level security;
revoke all on public.lesson_blocks from anon;
grant select, insert, update, delete on public.lesson_blocks to authenticated;

drop policy if exists "Verified faculty can view own lesson blocks" on public.lesson_blocks;
create policy "Verified faculty can view own lesson blocks" on public.lesson_blocks
 for select to authenticated using (exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id = lesson_blocks.lesson_id and l.created_by = (select auth.uid())
     and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
     and p.role = 'faculty' and p.faculty_verified = true
 ));

drop policy if exists "Verified faculty can create own lesson blocks" on public.lesson_blocks;
create policy "Verified faculty can create own lesson blocks" on public.lesson_blocks
 for insert to authenticated with check (exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id = lesson_blocks.lesson_id and l.created_by = (select auth.uid())
     and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
     and p.role = 'faculty' and p.faculty_verified = true
 ));

drop policy if exists "Verified faculty can update own lesson blocks" on public.lesson_blocks;
create policy "Verified faculty can update own lesson blocks" on public.lesson_blocks
 for update to authenticated using (exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id = lesson_blocks.lesson_id and l.created_by = (select auth.uid())
     and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
     and p.role = 'faculty' and p.faculty_verified = true
 )) with check (exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id = lesson_blocks.lesson_id and l.created_by = (select auth.uid())
     and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
     and p.role = 'faculty' and p.faculty_verified = true
 ));

drop policy if exists "Verified faculty can delete own lesson blocks" on public.lesson_blocks;
create policy "Verified faculty can delete own lesson blocks" on public.lesson_blocks
 for delete to authenticated using (exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id = lesson_blocks.lesson_id and l.created_by = (select auth.uid())
     and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
     and p.role = 'faculty' and p.faculty_verified = true
 ));

create or replace function public.set_lesson_block_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists lesson_blocks_updated_at on public.lesson_blocks;
create trigger lesson_blocks_updated_at before update on public.lesson_blocks
 for each row execute function public.set_lesson_block_updated_at();

-- Private bucket. Object names must begin with the owned lesson UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-images', 'lesson-images', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif','image/svg+xml'])
on conflict (id) do nothing;

drop policy if exists "Verified faculty can read own lesson images" on storage.objects;
create policy "Verified faculty can read own lesson images" on storage.objects
 for select to authenticated using (
  bucket_id = 'lesson-images' and exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id::text = split_part(name, '/', 1) and l.created_by = (select auth.uid())
    and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
    and p.role = 'faculty' and p.faculty_verified = true
  )
 );

drop policy if exists "Verified faculty can upload lesson images" on storage.objects;
create policy "Verified faculty can upload lesson images" on storage.objects
 for insert to authenticated with check (
  bucket_id = 'lesson-images' and exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id::text = split_part(name, '/', 1) and l.created_by = (select auth.uid())
    and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
    and p.role = 'faculty' and p.faculty_verified = true
  )
 );

drop policy if exists "Verified faculty can delete own lesson images" on storage.objects;
create policy "Verified faculty can delete own lesson images" on storage.objects
 for delete to authenticated using (
  bucket_id = 'lesson-images' and exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id::text = split_part(name, '/', 1) and l.created_by = (select auth.uid())
    and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
    and p.role = 'faculty' and p.faculty_verified = true
  )
 );

drop policy if exists "Verified faculty can update own lesson images" on storage.objects;
create policy "Verified faculty can update own lesson images" on storage.objects
 for update to authenticated using (
  bucket_id = 'lesson-images' and exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id::text = split_part(name, '/', 1) and l.created_by = (select auth.uid())
    and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
    and p.role = 'faculty' and p.faculty_verified = true
  )
 ) with check (
  bucket_id = 'lesson-images' and exists (
   select 1 from public.lessons l
   join public.modules m on m.id = l.module_id
   join public.subjects s on s.id = m.subject_id
   join public.profiles p on p.id = s.created_by
   where l.id::text = split_part(name, '/', 1) and l.created_by = (select auth.uid())
    and m.created_by = (select auth.uid()) and s.created_by = (select auth.uid())
    and p.role = 'faculty' and p.faculty_verified = true
  )
 );

-- Course Coordinators own module, lesson, lesson-block, and lesson-image
-- management. Faculty retain read access to content for their assigned
-- subjects, while their existing read access to their own legacy content
-- remains intact.

-- Remove the original Faculty write policies. Coordinator write policies
-- created in 202612200008_subject_coordinators.sql remain unchanged.
drop policy if exists "Verified faculty can create modules in own subjects"
  on public.modules;
drop policy if exists "Verified faculty can update modules in own subjects"
  on public.modules;
drop policy if exists "Verified faculty can delete modules in own subjects"
  on public.modules;

drop policy if exists "Verified faculty can create lessons in own subjects"
  on public.lessons;
drop policy if exists "Verified faculty can update lessons in own subjects"
  on public.lessons;
drop policy if exists "Verified faculty can delete lessons in own subjects"
  on public.lessons;

drop policy if exists "Verified faculty can create own lesson blocks"
  on public.lesson_blocks;
drop policy if exists "Verified faculty can update own lesson blocks"
  on public.lesson_blocks;
drop policy if exists "Verified faculty can delete own lesson blocks"
  on public.lesson_blocks;

-- Keep the existing owner-based Faculty SELECT policies. Add read access to
-- coordinator-managed content when the Faculty member has an active subject
-- assignment.
drop policy if exists "Assigned faculty can view modules" on public.modules;
create policy "Assigned faculty can view modules"
  on public.modules for select to authenticated using (
    exists (
      select 1
        from public.subject_faculty_assignments assignment
        join public.profiles faculty on faculty.id = assignment.faculty_id
       where assignment.subject_id = modules.subject_id
         and assignment.faculty_id = (select auth.uid())
         and assignment.is_active = true
         and faculty.role = 'faculty'
         and faculty.faculty_verified = true
         and faculty.is_active = true
    )
  );

drop policy if exists "Assigned faculty can view lessons" on public.lessons;
create policy "Assigned faculty can view lessons"
  on public.lessons for select to authenticated using (
    exists (
      select 1
        from public.modules module
        join public.subject_faculty_assignments assignment
          on assignment.subject_id = module.subject_id
        join public.profiles faculty on faculty.id = assignment.faculty_id
       where module.id = lessons.module_id
         and assignment.faculty_id = (select auth.uid())
         and assignment.is_active = true
         and faculty.role = 'faculty'
         and faculty.faculty_verified = true
         and faculty.is_active = true
    )
  );

drop policy if exists "Assigned faculty can view lesson blocks"
  on public.lesson_blocks;
create policy "Assigned faculty can view lesson blocks"
  on public.lesson_blocks for select to authenticated using (
    exists (
      select 1
        from public.lessons lesson
        join public.modules module on module.id = lesson.module_id
        join public.subject_faculty_assignments assignment
          on assignment.subject_id = module.subject_id
        join public.profiles faculty on faculty.id = assignment.faculty_id
       where lesson.id = lesson_blocks.lesson_id
         and assignment.faculty_id = (select auth.uid())
         and assignment.is_active = true
         and faculty.role = 'faculty'
         and faculty.faculty_verified = true
         and faculty.is_active = true
    )
  );

-- Faculty can read images attached to lessons in their active subject
-- assignments. Existing Faculty image write policies are removed below.
drop policy if exists "Assigned faculty can read lesson images" on storage.objects;
create policy "Assigned faculty can read lesson images"
  on storage.objects for select to authenticated using (
    bucket_id = 'lesson-images'
    and exists (
      select 1
        from public.lessons lesson
        join public.modules module on module.id = lesson.module_id
        join public.subject_faculty_assignments assignment
          on assignment.subject_id = module.subject_id
        join public.profiles faculty on faculty.id = assignment.faculty_id
       where lesson.id::text = split_part(storage.objects.name, '/', 1)
         and assignment.faculty_id = (select auth.uid())
         and assignment.is_active = true
         and faculty.role = 'faculty'
         and faculty.faculty_verified = true
         and faculty.is_active = true
    )
  );

drop policy if exists "Verified faculty can upload lesson images"
  on storage.objects;
drop policy if exists "Verified faculty can delete own lesson images"
  on storage.objects;
drop policy if exists "Verified faculty can update own lesson images"
  on storage.objects;

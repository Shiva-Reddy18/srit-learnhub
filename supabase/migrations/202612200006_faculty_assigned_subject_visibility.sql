-- Allow verified faculty to see subjects assigned to their own account.
-- Faculty assignment reads remain limited to active assignments for the caller.
drop policy if exists "Faculty can view own active subject assignments"
  on public.subject_faculty_assignments;
create policy "Faculty can view own active subject assignments"
  on public.subject_faculty_assignments
  for select to authenticated
  using (
    faculty_id = (select auth.uid())
    and is_active = true
    and exists (
      select 1
      from public.profiles faculty
      where faculty.id = (select auth.uid())
        and faculty.role = 'faculty'
        and faculty.is_active = true
        and faculty.faculty_verified = true
    )
  );

drop policy if exists "Assigned faculty can view subjects"
  on public.subjects;
create policy "Assigned faculty can view subjects"
  on public.subjects
  for select to authenticated
  using (
    exists (
      select 1
      from public.subject_faculty_assignments assignment
      where assignment.subject_id = subjects.id
        and assignment.faculty_id = (select auth.uid())
        and assignment.is_active = true
    )
  );

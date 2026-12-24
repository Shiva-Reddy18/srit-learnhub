-- Subject creation is managed through the existing Admin-only INSERT policy.
-- Faculty retain subject read access and their existing teaching permissions.
drop policy if exists "Verified faculty can create own subjects"
  on public.subjects;

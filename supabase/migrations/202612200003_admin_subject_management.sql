-- Admin-managed subject identity and many-to-many branch offerings.
alter table public.subjects add column if not exists department text;
alter table public.subjects add column if not exists is_active boolean not null default true;

-- Preserve the existing globally unique subject code and also prevent case or
-- whitespace variants from creating a second repository for one code.
do $$
begin
  if exists (
    select 1 from public.subjects
    group by lower(trim(code)) having count(*) > 1
  ) then
    raise exception 'Duplicate subject codes exist after case/whitespace normalization; resolve those rows before applying this migration.';
  end if;
end;
$$;
create unique index if not exists subjects_normalized_code_unique
  on public.subjects (lower(trim(code)));

create table if not exists public.subject_branches (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  branch text not null check (length(trim(branch)) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index if not exists subject_branches_subject_branch_unique
  on public.subject_branches (subject_id, lower(trim(branch)));
create index if not exists subject_branches_branch_idx
  on public.subject_branches (lower(trim(branch)));

alter table public.subject_branches enable row level security;
revoke all on public.subject_branches from anon;
grant select, insert, delete on public.subject_branches to authenticated;

-- Subject owners continue using the existing verified-faculty policies.
-- These Admin policies grant write access only to active Admin profiles.
drop policy if exists "Admins can view subjects for overview" on public.subjects;
drop policy if exists "Admins can view all subjects" on public.subjects;
create policy "Admins can view all subjects" on public.subjects
  for select to authenticated using (public.is_active_admin());

drop policy if exists "Admins can create subjects" on public.subjects;
create policy "Admins can create subjects" on public.subjects
  for insert to authenticated with check (public.is_active_admin() and created_by = (select auth.uid()));

drop policy if exists "Admins can update subjects" on public.subjects;
create policy "Admins can update subjects" on public.subjects
  for update to authenticated using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "Admins can view subject branch offerings" on public.subject_branches;
create policy "Admins can view subject branch offerings" on public.subject_branches
  for select to authenticated using (public.is_active_admin());

drop policy if exists "Admins can add subject branch offerings" on public.subject_branches;
create policy "Admins can add subject branch offerings" on public.subject_branches
  for insert to authenticated with check (public.is_active_admin());

drop policy if exists "Admins can remove subject branch offerings" on public.subject_branches;
create policy "Admins can remove subject branch offerings" on public.subject_branches
  for delete to authenticated using (public.is_active_admin());

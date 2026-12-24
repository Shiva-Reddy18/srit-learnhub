-- Dynamic department catalog and subject foreign-key migration.
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  code text not null unique check (length(trim(code)) between 2 and 32),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists departments_normalized_name_unique
  on public.departments (lower(trim(name)));

-- Migrate every distinct non-empty legacy subject department before adding
-- the FK. The short hash keeps codes unique for punctuation/case variants.
insert into public.departments (name, code)
select legacy.name,
  'DEP_' || coalesce(nullif(left(regexp_replace(upper(legacy.name), '[^A-Z0-9]+', '', 'g'), 19), ''), 'GENERAL')
    || '_' || upper(substr(md5(legacy.normalized_name), 1, 8))
from (
  select min(trim(department)) as name, lower(trim(department)) as normalized_name
  from public.subjects
  where department is not null and length(trim(department)) > 0
  group by lower(trim(department))
) as legacy
on conflict do nothing;

alter table public.subjects add column if not exists department_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.subjects'::regclass
      and conname = 'subjects_department_id_fkey'
  ) then
    alter table public.subjects add constraint subjects_department_id_fkey
      foreign key (department_id) references public.departments(id) on delete restrict;
  end if;
end;
$$;

update public.subjects s
set department_id = d.id
from public.departments d
where s.department is not null
  and length(trim(s.department)) > 0
  and lower(trim(s.department)) = lower(trim(d.name))
  and s.department_id is distinct from d.id;

create index if not exists subjects_department_id_idx on public.subjects(department_id);

alter table public.departments enable row level security;
revoke all on public.departments from anon;
grant select, insert, update on public.departments to authenticated;

drop policy if exists "Admins can view departments" on public.departments;
create policy "Admins can view departments" on public.departments
  for select to authenticated using (public.is_active_admin());
drop policy if exists "Active users can view active departments" on public.departments;
create policy "Active users can view active departments" on public.departments
  for select to authenticated using (is_active = true and public.is_active_user());
drop policy if exists "Admins can create departments" on public.departments;
create policy "Admins can create departments" on public.departments
  for insert to authenticated with check (public.is_active_admin());
drop policy if exists "Admins can update departments" on public.departments;
create policy "Admins can update departments" on public.departments
  for update to authenticated using (public.is_active_admin())
  with check (public.is_active_admin());

create or replace function public.set_department_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
drop trigger if exists departments_updated_at on public.departments;
create trigger departments_updated_at before update on public.departments
  for each row execute function public.set_department_updated_at();

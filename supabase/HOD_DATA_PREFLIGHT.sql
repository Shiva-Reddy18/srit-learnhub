-- Read-only preflight for the HOD Management migration.
-- Run against the target project before 202612230001_hod_management.sql.
-- A match_count other than one needs explicit resolution before migration.
select p.id, p.email, p.role, p.department as legacy_department,
       count(distinct d.id) as match_count
from public.profiles p
left join lateral (
  select d.id from public.departments d
  where lower(trim(p.department)) = lower(trim(d.name))
     or lower(trim(p.department)) = lower(trim(d.code))
) d on true
where p.role in ('hod', 'coordinator', 'faculty', 'student')
group by p.id, p.email, p.role, p.department
having count(distinct d.id) <> 1
order by p.role, p.email;

-- Student mapping review. Legacy department matches are candidates for safe
-- review. Branch matches are informational only and must never be auto-applied:
-- profiles.branch is free text and has no authoritative department mapping.
select
  p.id as student_profile_id,
  p.email,
  p.branch,
  p.department as legacy_department,
  coalesce(legacy_matches.matches, '[]'::jsonb) as legacy_department_matches,
  coalesce(branch_matches.matches, '[]'::jsonb) as branch_text_matches,
  coalesce(legacy_matches.match_count, 0) as legacy_department_match_count,
  coalesce(branch_matches.match_count, 0) as branch_text_match_count
from public.profiles p
left join lateral (
  select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'code', d.code) order by d.name) as matches,
         count(*)::integer as match_count
  from public.departments d
  where nullif(trim(p.department), '') is not null
    and (lower(trim(p.department)) = lower(trim(d.name))
      or lower(trim(p.department)) = lower(trim(d.code)))
) legacy_matches on true
left join lateral (
  select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'code', d.code) order by d.name) as matches,
         count(*)::integer as match_count
  from public.departments d
  where nullif(trim(p.branch), '') is not null
    and (lower(trim(p.branch)) = lower(trim(d.name))
      or lower(trim(p.branch)) = lower(trim(d.code)))
) branch_matches on true
where p.role = 'student'
order by p.email;

-- These subjects remain hidden from HODs until Super Admin assigns a department.
select s.id, s.code, s.name, s.department as legacy_department
from public.subjects s where s.department_id is null order by s.code;

select d.id, d.name, d.code from public.departments d
where not d.is_active order by d.name;

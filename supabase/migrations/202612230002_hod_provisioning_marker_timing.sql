-- 202612230002_hod_provisioning_marker_timing.sql
--
-- Preserve INSERT-time provisioning and also provision when Auth stores the
-- trusted app_metadata marker in a follow-up UPDATE.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_role text := new.raw_user_meta_data ->> 'role';
  selected_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  selected_roll text := nullif(trim(new.raw_user_meta_data ->> 'roll_number'), '');
  selected_faculty text := nullif(trim(new.raw_user_meta_data ->> 'faculty_id'), '');
  selected_department_id uuid;
  selected_department text;
  existing_profile public.profiles%rowtype;
begin
  -- Only the trusted account-management function may provision profiles.
  if (new.raw_app_meta_data ->> 'srit_provisioned_by')
       is distinct from 'admin-management' then
    return new;
  end if;

  begin
    selected_department_id :=
      nullif(trim(new.raw_user_meta_data ->> 'department_id'), '')::uuid;
  exception when invalid_text_representation then
    raise exception 'Canonical department ID is invalid';
  end;

  if selected_role is null
     or selected_role not in ('student', 'faculty', 'coordinator', 'hod') then
    raise exception 'Institutional role is invalid';
  end if;

  if selected_name = '' or length(selected_name) > 120 then
    raise exception 'Valid name is required';
  end if;

  if selected_role = 'student'
     and (selected_roll is null or selected_faculty is not null) then
    raise exception 'Student roll number is required';
  end if;

  if selected_role in ('faculty', 'coordinator', 'hod')
     and (selected_faculty is null or selected_roll is not null) then
    raise exception 'A unique faculty ID is required';
  end if;

  if selected_department_id is null then
    raise exception 'A canonical department is required';
  end if;

  select d.name
    into selected_department
    from public.departments d
   where d.id = selected_department_id
     and d.is_active = true;

  if selected_department is null then
    raise exception 'The selected department does not exist or is inactive';
  end if;

  insert into public.profiles (
    id,
    full_name,
    email,
    role,
    roll_number,
    faculty_id,
    faculty_verified,
    branch,
    academic_year,
    semester,
    department,
    department_id,
    is_active
  )
  values (
    new.id,
    selected_name,
    new.email,
    selected_role,
    selected_roll,
    selected_faculty,
    selected_role in ('faculty', 'coordinator', 'hod'),
    nullif(trim(new.raw_user_meta_data ->> 'branch'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'academic_year'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'semester'), ''),
    selected_department,
    selected_department_id,
    true
  )
  on conflict (id) do nothing;

  -- A conflict on Auth user ID is acceptable only when the existing profile
  -- matches every profile field this provisioning request supplies.
  select p.*
    into existing_profile
    from public.profiles p
   where p.id = new.id;

  if not found then
    raise exception 'Provisioned profile could not be verified';
  end if;

  if existing_profile.full_name is distinct from selected_name
     or existing_profile.email is distinct from new.email
     or existing_profile.role is distinct from selected_role
     or existing_profile.department_id is distinct from selected_department_id
     or existing_profile.faculty_id is distinct from selected_faculty
     or existing_profile.roll_number is distinct from selected_roll
     or existing_profile.faculty_verified is distinct from
          (selected_role in ('faculty', 'coordinator', 'hod'))
     or existing_profile.branch is distinct from
          nullif(trim(new.raw_user_meta_data ->> 'branch'), '')
     or existing_profile.academic_year is distinct from
          nullif(trim(new.raw_user_meta_data ->> 'academic_year'), '')
     or existing_profile.semester is distinct from
          nullif(trim(new.raw_user_meta_data ->> 'semester'), '')
     or existing_profile.department is distinct from selected_department
     or existing_profile.is_active is distinct from true then
    raise exception 'Existing profile does not match trusted provisioning data';
  end if;

  return new;
end;
$$;

-- Fire only when the marker transitions from any other value to the exact
-- trusted marker. Leave all existing INSERT triggers untouched.
drop trigger if exists on_auth_user_provisioning_marker_updated on auth.users;

create trigger on_auth_user_provisioning_marker_updated
  after update of raw_app_meta_data on auth.users
  for each row
  when (
    (old.raw_app_meta_data ->> 'srit_provisioned_by')
      is distinct from 'admin-management'
    and
    (new.raw_app_meta_data ->> 'srit_provisioned_by')
      = 'admin-management'
  )
  execute function public.handle_new_user();

-- Verification: list every non-internal INSERT trigger on auth.users that
-- calls handle_new_user(), without assuming its deployed trigger name.
select
  t.tgname as trigger_name,
  pg_get_triggerdef(t.oid, true) as trigger_definition,
  t.tgenabled as enabled_state
from pg_trigger t
where t.tgrelid = 'auth.users'::regclass
  and not t.tgisinternal
  and t.tgfoid = 'public.handle_new_user()'::regprocedure
  and (t.tgtype & 4) = 4 -- INSERT event
order by t.tgname;

-- Verification: inspect the UPDATE trigger and confirm its exact definition.
select
  t.tgname as trigger_name,
  pg_get_triggerdef(t.oid, true) as trigger_definition,
  t.tgenabled as enabled_state
from pg_trigger t
where t.tgrelid = 'auth.users'::regclass
  and not t.tgisinternal
  and t.tgname = 'on_auth_user_provisioning_marker_updated';

-- Verification: inspect the full installed function, including security
-- definer and search_path settings.
select pg_get_functiondef('public.handle_new_user()'::regprocedure);

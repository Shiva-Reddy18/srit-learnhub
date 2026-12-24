-- Correct role validation and trust verification for Admin-provisioned accounts.
-- Apply after 202612200001_admin_accounts.sql when that migration was already run.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  selected_role text := new.raw_user_meta_data ->> 'role';
  selected_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  selected_roll text := nullif(trim(new.raw_user_meta_data ->> 'roll_number'), '');
  selected_faculty text := nullif(trim(new.raw_user_meta_data ->> 'faculty_id'), '');
begin
  if (new.raw_app_meta_data ->> 'srit_provisioned_by') is distinct from 'admin-management' then
    return new;
  end if;
  if selected_role is null then
    raise exception 'Institutional role is required';
  end if;
  if selected_role not in ('student', 'faculty', 'coordinator') then
    raise exception 'Institutional role must be student, faculty, or coordinator';
  end if;
  if selected_name = '' or length(selected_name) > 120 then
    raise exception 'Valid name is required';
  end if;
  if selected_role = 'student' and (selected_roll is null or selected_faculty is not null) then
    raise exception 'Student roll number is required';
  end if;
  if selected_role in ('faculty','coordinator') and (selected_faculty is null or selected_roll is not null) then
    raise exception 'Faculty ID is required';
  end if;
  insert into public.profiles (id, full_name, email, role, roll_number, faculty_id, faculty_verified, branch, academic_year, semester, department, is_active)
  values (new.id, selected_name, new.email, selected_role, selected_roll, selected_faculty,
    selected_role in ('faculty', 'coordinator'),
    nullif(trim(new.raw_user_meta_data ->> 'branch'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'academic_year'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'semester'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'department'), ''), true);
  return new;
end;
$$;

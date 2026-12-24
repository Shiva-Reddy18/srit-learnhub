# HOD Management deployment review

No SQL has been run and the Edge Function has not been deployed.

## 1. Inspect and resolve data

1. Run `supabase/HOD_DATA_PREFLIGHT.sql` against the target project in the Supabase SQL Editor.
2. Review all returned profile rows. Set a canonical `profiles.department_id` for every existing Student, Faculty, and Coordinator. A `match_count` of zero means no safe legacy mapping; above one means ambiguous matching. Do not infer a Student department from `branch` unless the institution has confirmed an exact branch-to-department mapping.
3. Review subjects with null `department_id`. They may remain null; HODs will not see them until Super Admin assigns an active department.
4. Review inactive departments. Their existing profile and subject relationships remain intact. New account provisioning and new/replacement assignments to those departments are blocked.

The migration also stops with the unresolved profile list if it is applied before required profile assignments are resolved.

## 2. Apply database migration

After the profile preflight is clean, review and manually apply:

```text
supabase/migrations/202612230001_hod_management.sql
```

This migration adds canonical profile departments, role/identifier constraints, scoped HOD policies, safe provisioning trigger rules, and active-department assignment guards. It does not modify earlier migrations.

## 3. Deploy Edge Function

Review `supabase/functions/admin-user-management/index.ts`, then deploy through the intended Supabase project:

```text
supabase functions deploy admin-user-management
```

Confirm the function environment still has `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, `RESEND_API_KEY`, and `INVITE_FROM_EMAIL` configured. The service role key must remain server-side.

## 4. Release frontend

Build and release the frontend after the database migration and Edge Function are available. The application expects `profiles.department_id` to exist and the updated Edge Function to accept `departmentId` for Super Admin account creation.

## 5. Verify permissions

Use separate test accounts and at least two active departments to verify:

- Super Admin sees institution-wide data and can create HOD, Faculty, Coordinator, and Students in selected active departments.
- HOD sees only department Students and subjects; HOD-created Students are assigned from the caller profile even if a request contains another department ID.
- HOD cannot create or status-manage Faculty, Coordinator, HOD, Admin, or another department's Student.
- Direct profile/subject queries cannot bypass HOD RLS.
- Null-department subjects are hidden from HODs.
- New account or department assignments to an inactive department fail, while existing department IDs remain unchanged after department deactivation.
- Existing Admin, Coordinator, Faculty, and Student login, content, and account workflows continue to work.

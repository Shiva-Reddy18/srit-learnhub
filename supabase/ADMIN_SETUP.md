# SRIT LearnHub Admin setup

This phase adds Admin and Course Coordinator roles, removes public registration from the app, and provisions student, faculty, and coordinator accounts through a server-side Edge Function.

## Apply database changes

In Supabase SQL Editor, run `migrations/202612200001_admin_accounts.sql` after migrations `202612170001_profiles_auth.sql` through `202612170005_lesson_blocks.sql`, then run `migrations/202612200002_admin_provisioning_corrections.sql`. If `202612200001_admin_accounts.sql` was already applied, only the correction migration is needed. These changes update constraints and triggers in place; they do not delete existing records.

## Disable public signups

The repository `supabase/config.toml` sets `auth.enable_signup = false`. For the hosted project, also open **Authentication → Settings → User Signups** and disable new user signups. Admin API user creation remains available. This is required to block direct Auth API registrations outside the LearnHub UI.

## Bootstrap the first Admin account

1. In Supabase Dashboard, open **Authentication → Users** and invite the trusted institutional Admin email. The updated trigger deliberately creates no profile for dashboard-created users.
2. In **SQL Editor**, substitute the actual email and name in this statement and run it:

```sql
insert into public.profiles (id, full_name, email, role, faculty_verified, is_active)
select id, 'Trusted Admin Name', email, 'admin', false, true
from auth.users
where lower(email) = lower('admin@srit.example');
```

3. The invited Admin opens the Supabase invitation email and completes the initial password flow. The profile row is the trusted role source. There is no public UI or Edge Function operation to create another Admin.

## Configure and deploy secure account provisioning

Configure these Edge Function secrets (never put them in a Vite `VITE_*` variable or frontend `.env`):

- `RESEND_API_KEY`: API key for the email provider used for setup messages.
- `INVITE_FROM_EMAIL`: verified sender, such as `SRIT LearnHub <accounts@your-verified-domain>`.
- `APP_URL`: hosted LearnHub origin, with no path or trailing slash.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the Supabase Edge Function environment; confirm the service-role secret is available there.

Example deployment commands:

```sh
supabase secrets set RESEND_API_KEY=... INVITE_FROM_EMAIL='SRIT LearnHub <accounts@your-domain>' APP_URL=https://learnhub.example.edu
supabase functions deploy admin-user-management
```

In **Authentication → URL Configuration**, allow `${APP_URL}/auth/set-password` as a redirect URL. The function creates an Auth account without a password and emails a one-time recovery/setup link; it does not return or log credentials. The user sets their own password in LearnHub.

## Security and testing notes

- `admin-user-management` verifies the bearer session and checks the caller's active Admin profile server-side before every operation.
- Admin can create Student, Faculty, or Course Coordinator accounts. Admin creation is intentionally excluded from the function.
- The auth trigger only creates provisioned profiles for users carrying a server-only `app_metadata.srit_provisioned_by` marker. Browser signup metadata is not trusted.
- RLS permits Admin profile reads and overview subject counts. Existing owner and verified-faculty write policies remain in force. Role and institutional identity fields remain immutable to browser clients.
- Deactivation bans the Auth user and updates `profiles.is_active` through the Edge Function. Admin accounts cannot be deactivated from this screen.
- Local build success does not verify hosted SQL, Edge Function secrets, email delivery, Auth redirect settings, or the first Admin bootstrap. Test those in the Supabase project after setup.


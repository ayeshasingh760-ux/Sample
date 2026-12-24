# Mapzy client growth portal

Phase 1 foundation for a private client portal and operations console. It uses Next.js, TypeScript, Supabase Auth, and PostgreSQL. The supplied workspace had no existing operations repository, so this project starts with a new schema rather than replacing any existing tables.

## What is included

- Invite-only email-link and phone-OTP login.
- Roles for client owner, client staff, operations executive, operations manager, and admin.
- PostgreSQL row-level security for client and location isolation; staff location access is opt-in and fail-closed.
- Admin console to create clients/locations, invite or assign users, assign executives, and revoke memberships.
- Immediate server-side access revocation through active-membership checks.
- Core Mapzy-owned tables for memberships, work, targets, consents, notification preferences, and audit records.
- Separate Google connection/cache tables. Google content is not populated by sample data. Cache expiry is constrained to 29 days; the Phase 2 scheduled purge is not enabled yet.
- Two prominently labelled sample clients: one location for Cedar Street Bakery and three for Harborlight Dental Group. Sample work is explicitly fictional; no sample Google metrics are presented.
- Automated database access tests in `supabase/tests/phase1_access.test.sql`.

## Local setup

Requirements: Node.js 20.9+, npm, Docker, and the Supabase CLI.

1. Copy `.env.example` to `.env.local` and add the portal URL, Supabase project URL, anon key, and service-role key. The service-role key must remain server-side.
2. Start local Supabase and apply the migration:

   ```sh
   npx supabase start
   npx supabase db reset
   ```

3. Configure Supabase Auth email delivery and an SMS provider. Phone sign-in requires a configured SMS provider; use provider test numbers while developing.
4. Create the first admin: invite the initial account through Supabase Auth, then run this once in the Supabase SQL editor as the database owner, replacing the email:

   ```sql
   insert into public.memberships (user_id, client_id, role)
   select id, null, 'admin'
   from public.users
   where lower(email) = lower('admin@example.com')
   on conflict do nothing;
   ```

5. Start the portal:

   ```sh
   npm install
   npm run dev
   ```

6. Validate:

   ```sh
   npm run lint
   npm run typecheck
   npm run test:db
   npm run build
   ```

The Supabase Auth URL allow-list must include the deployed portal's `/auth/confirm` callback. For production, configure custom SMTP, SMS delivery, HTTPS, authorized domains, database backups, and monitoring before inviting real users.

## Security boundaries

- Browser requests use the Supabase anon key and are constrained by PostgreSQL RLS.
- The service-role key is used only in server routes after a fresh authenticated user check and global admin/manager membership check.
- Membership writes go through service-only SQL functions. Client staff require a location assignment; operations executives require an explicit client assignment.
- Google token/cache tables have no end-user policies or grants. When Google integration is added, tokens must be encrypted by the application before persistence and never sent to the browser.
- Do not add Google API-derived values to permanent history, analytics, or sample data. Phase 2 must implement short-lived cache deletion and access revocation.
- Consent records are action-specific; no Google profile edits or review replies are implemented in this phase.

## Current gaps

- No real Google API connection or dashboard metrics yet.
- The Google token encryption service and scheduled expired-cache deletion belong to Phase 2.
- SMS works only after configuring an SMS provider. This workspace has no Node.js/npm, Docker, Supabase CLI, database, or project credentials installed/configured, so delivery and database tests cannot run here yet.
- The initial admin must be bootstrapped by a database owner as documented above.

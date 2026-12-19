# NHS Examination Management System

A Next.js and Supabase application for Nyamata High School examination room allocation.

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set the public Supabase project values:

   ```text
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

3. Apply the Supabase migrations in numeric order (`001` through `009`). Migration
   `007_examination_allocation_workflow.sql` adds academic years and terms,
   examination uniqueness, versioned allocations, allocation checks, and
   administrator-only transactional functions. It intentionally stops if
   examinations or allocations already exist; reconcile any such records before
   applying it rather than discarding history.
4. Enable Email authentication and create an administrator profile:

   ```sql
   insert into public.profiles (id, full_name, role)
   values ('<authenticated-user-uuid>', 'Dean of Studies', 'administrator');
   ```

   Alternatively, create the Auth user first and update the automatically-created profile:

   ```sql
   update public.profiles
   set role = 'administrator'
   where id = '<authenticated-user-uuid>';
   ```

5. Start the application:

   ```bash
   npm run dev
   ```

## Environment variables

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase anonymous/publishable key only. Never use or expose the service-role key.
- `SUPABASE_SECRET_KEY`: Server-only Supabase secret key for the one-time seed script. Never place this in browser or `NEXT_PUBLIC_*` variables.

## Database

The initial migration creates examination rooms and the original classes. Later
migrations add the 22 student class combinations, live student enrolments, and
academic-year/term-aware examinations and allocations. Examination allocations
are versioned, linked to their examination, validated and persisted through
administrator-only PostgreSQL functions. Creating an examination does not
generate an allocation. Migration `009` seeds 2026–2027 as the initial active
year and adds administrator-controlled consecutive-year transitions. New
examinations and allocation changes are restricted to the active year; prior
year records remain available as history.

## Validation

```bash
npm run lint
npm run build
npx tsc --noEmit
```

## Initial student seed

The one-time migration source is:

```text
data/Nyamata_HS_Initial_Student_Seed_2026-2027.csv
```

Preview and validate it without database writes:

```bash
node scripts/seed-student-registry.mjs
```

For a service-role server environment, commit it with:

```text
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-server-only-secret-key
```

```bash
node scripts/seed-student-registry.mjs --commit
```

The script is idempotent and refuses to commit records when the CSV has missing fields, duplicate source keys, or invalid groups.

## Implementation status

Implemented:
- Next.js App Router foundation
- NHS institutional responsive shell and navigation
- Protected Supabase authentication routes and sign-out
- Database migration and RLS policies
- Supabase browser/server integration structure
- Database-backed dashboard queries
- Persistent room capacity and active-status management
- Seeded, validated allocation engine
- Academic-year and three-term management
- BOT, MID, and END examination creation with duplicate prevention
- Examination directory, filters, details, and allocation history
- Explicit allocation preview, capacity validation, version creation, and publishing
- Allocation detail views grouped by examination and academic term

Remaining:
- Apply migration `007_examination_allocation_workflow.sql` to the configured Supabase project.
- Configure administrator authentication and academic years/terms in the live environment.
- PDF and Excel report generation

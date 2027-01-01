# MondOps — Request Intake & Ops Console

**MondOps** is a full-stack service request intake and operations management platform for **Mondovia Private Limited**.

A full-stack customer service request intake portal and secured internal operations console built with **Next.js (App Router)**, **TypeScript (strict mode)**, **Tailwind CSS**, **Supabase PostgreSQL**, **Supabase Auth**, **Zod**, **React Hook Form**, and **Vitest**.

---

## 1. Project Overview

The application provides two separated experiences backed by one relational PostgreSQL database with strict Row-Level Security (RLS):

1. **Public Customer Portal (`/request`)** — Allows customers to submit service requests with zero authentication, client + server Zod validation, duplicate-submission protection, and instant generation of a unique Request ID (`REQ-YYYY-XXXX`).
2. **Private Staff Operations Console (`/login`, `/dashboard`, `/dashboard/requests`, `/dashboard/requests/[id]`)** — Restricted exclusively to provisioned staff accounts in `public.staff_members`. Staff can inspect queue metrics, search/filter/paginate real database records, assign active providers (preserving history), and advance requests along the strict forward-only lifecycle (`new → contacted → matched → closed`).

---

## 2. Main Features

- Public customer intake form with required field indicators, Zod validation, loading spinner, duplicate-submit guard, and success/error screens.
- Server-enforced initial request status (`new`) and unique sequence-backed `request_number`.
- Staff authentication via Supabase Auth (email/password) using secure cookie-based sessions (`@supabase/ssr`).
- No public staff registration; unauthorized authenticated users are blocked both by server helpers and by PostgreSQL RLS.
- Server-side searchable, filterable (status, service type, city/area), and paginated request listing table.
- Request detail view with customer details, workflow controls, confirmation dialog, chronological audit timeline, and full assignment history.
- Smart provider ordering in the assignment dropdown (active providers only, prioritized by matching service type, area, and language).
- Atomic PostgreSQL RPC functions using `FOR UPDATE` / `FOR SHARE` row locking to prevent concurrent transition bypasses.
- Admin-only **Provider Management** module (`/dashboard/providers`) with RBAC (`admin` vs `staff`), summary counts, search/filtering, Add/Edit modal, duplicate prevention, and soft activate/deactivate (no physical deletes so historical assignments remain intact).
- Automated Vitest test suite covering status transitions, provider assignment rules, Provider Management RBAC, audit events, API routes, and Zod schemas.

---

## 3. Technology Stack

- **Framework:** Next.js 16 (App Router) + React 19
- **Language:** TypeScript (strict mode)
- **Styling & UI:** Tailwind CSS v4, Radix UI primitives (`dialog`, `label`, `slot`), `class-variance-authority`, `lucide-react`, `sonner`
- **Database & Auth:** Supabase PostgreSQL + Supabase Auth (`@supabase/supabase-js`, `@supabase/ssr`)
- **Validation & Forms:** Zod v4 + React Hook Form (`@hookform/resolvers`)
- **Testing:** Vitest
- **Deployment Target:** Vercel

---

## 4. Application Architecture

```text
request-intake-ops-console/
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql      # Tables, enum, sequence, indexes, triggers
│   │   └── 002_rls_and_rpcs.sql        # RLS policies, staff helpers, atomic RPCs
│   ├── seed.sql                        # Idempotent sample providers & requests
│   └── verify_rls.sql                  # Rollback-safe SQL security verification script
├── src/
│   ├── proxy.ts                        # Session cookie refresh + /dashboard auth redirect
│   ├── app/
│   │   ├── page.tsx                    # Landing page linking intake & staff console
│   │   ├── request/page.tsx            # Public customer request form
│   │   ├── login/page.tsx              # Staff email/password login
│   │   ├── dashboard/
│   │   │   ├── layout.tsx              # Protected staff layout (verifies staff_members)
│   │   │   ├── page.tsx                # Overview metrics & recent requests
│   │   │   └── requests/
│   │   │       ├── page.tsx            # Server-backed table with search/filters/pagination
│   │   │       └── [id]/page.tsx       # Request details, timeline, assignment history, controls
│   │   └── api/
│   │       ├── requests/route.ts       # POST (public create) & GET (staff list)
│   │       ├── requests/[id]/route.ts  # GET (staff detail)
│   │       ├── requests/[id]/status/route.ts   # PATCH (RPC status transition)
│   │       ├── requests/[id]/assign/route.ts   # POST (RPC provider assignment)
│   │       ├── requests/[id]/history/route.ts  # GET (assignments & audit events)
│   │       ├── providers/route.ts      # GET (staff provider listing)
│   │       └── auth/logout/route.ts    # POST (sign out)
│   ├── components/
│   │   ├── ui/                         # Reusable UI primitives
│   │   ├── public-request-form.tsx
│   │   ├── login-form.tsx
│   │   ├── ops-shell.tsx
│   │   ├── requests-table-client.tsx
│   │   ├── request-detail-actions.tsx
│   │   ├── request-timeline.tsx
│   │   ├── status-badge.tsx
│   │   ├── sign-out-button.tsx
│   │   └── state-views.tsx
│   ├── lib/
│   │   ├── constants.ts                # Service types, languages, status sequence
│   │   ├── errors.ts                   # Safe RPC error -> HTTP response mapper
│   │   ├── utils.ts                    # Class merge, formatting, filter sanitization
│   │   ├── domain/request-rules.ts     # Pure business rule functions
│   │   ├── validation/schemas.ts       # Zod schemas for client & server
│   │   └── supabase/                   # config, client, server, auth, data queries
│   └── types/database.ts
└── tests/
    ├── status-transitions.test.ts
    ├── provider-assignment.test.ts
    └── validation-schemas.test.ts
```

---

## 5. Database Schema

1. **`public.providers`** — Service providers (`id`, `name`, `phone`, `service_type`, `city_area`, `language`, `is_active`, `created_at`).
2. **`public.staff_members`** — Explicitly authorized staff (`id`, `user_id` referencing `auth.users`, `email`, `full_name`, `is_active`, `created_at`).
3. **`public.requests`** — Customer requests (`id`, unique `request_number`, `name`, `phone`, `service_type`, `city_area`, `preferred_date`, `language`, `notes`, `status` enum, nullable `assigned_provider_id`, `created_at`, `updated_at`).
4. **`public.assignments`** — Immutable assignment history (`id`, `request_id`, `provider_id`, `assigned_by`, `assigned_at`).
5. **`public.status_events`** — Append-only audit log (`id`, `request_id`, `event_type`, `old_status`, `new_status`, `provider_id`, `actor_id`, `created_at`, `metadata` JSONB).

Triggers handle unique `request_number` generation (`REQ-YYYY-XXXX`), `updated_at` timestamps, and automatic `request_created` audit events.

---

## 6. Supabase Setup, Migrations & Seed

1. Create a Supabase project at <https://supabase.com/dashboard>.
3. Open **SQL Editor** in your Supabase project and run these scripts **in order**:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_and_rpcs.sql`
   - `supabase/migrations/003_provider_management_rbac.sql` *(adds `staff_members.role`, Admin-only provider RLS policies, and `admin_*_provider` RPCs without auto-promoting existing staff)*
   - `supabase/seed.sql` *(safe to re-run; uses fixed UUIDs and `ON CONFLICT DO NOTHING`)*
4. Optional security verification: run `supabase/verify_rls.sql` and `supabase/verify_provider_rbac.sql` in the SQL Editor. Both execute inside `BEGIN ... ROLLBACK` so no test rows remain.
4. In **Authentication → Providers → Email**, keep Email sign-in enabled and disable public sign-ups (**Authentication → Sign In / Providers → Allow new users to sign up = OFF**).

---

## 7. Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase project values (found under **Project Settings → API**):

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

> **Note:** Legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` is also supported as a fallback if `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is not set.

> **Security Note:** This application intentionally does **not** use `SUPABASE_SERVICE_ROLE_KEY` at runtime. All staff queries and RPC calls execute with the authenticated staff user's session under PostgreSQL RLS.

---

## 8. Staff Account Provisioning

Because public staff registration is disabled:

1. In Supabase Dashboard, go to **Authentication → Users → Add user → Create new user**.
2. Enter the staff member's email and a strong password (enable **Auto Confirm User**).
3. Copy the newly created user's **UUID**.
4. In **SQL Editor**, insert a corresponding row into `public.staff_members`:

```sql
INSERT INTO public.staff_members (user_id, email, full_name, role, is_active)
VALUES (
  '<AUTH_USER_UUID>',
  'ops.admin@mondovia.in',
  'Operations Admin',
  'staff',
  true
)
ON CONFLICT (user_id) DO NOTHING;
```

### Designating the Initial Administrator (RBAC)

Migration `003_provider_management_rbac.sql` adds `role` defaulting to `'staff'` and **never** auto-promotes existing staff members. To grant **Admin** privileges (required for adding, editing, activating, and deactivating providers in `/dashboard/providers`), run this manually in Supabase **SQL Editor**:

```sql
UPDATE public.staff_members
SET role = 'admin'
WHERE email = '<ADMIN_EMAIL>'
  AND is_active = true;
```

| Capability | Regular Staff (`staff`) | Administrator (`admin`) |
| --- | --- | --- |
| View requests, details & histories | Yes | Yes |
| Assign active providers & update request statuses | Yes | Yes |
| View providers in Provider Management | Yes (read-only) | Yes |
| Add, edit, activate & deactivate providers | **No** (`403` + RLS blocked) | Yes |

5. Sign in at `/login` using those credentials.

---

## 9. Local Installation & Running

```bash
cd request-intake-ops-console
npm install
cp .env.example .env.local   # then fill in Supabase credentials
npm run dev
```

- Public form: <http://localhost:3000/request>
- Staff login: <http://localhost:3000/login>
- Dashboard: <http://localhost:3000/dashboard>

---

## 10. Authentication Flow

1. Staff logs in at `/login` via `supabase.auth.signInWithPassword`.
2. `@supabase/ssr` stores session tokens in cookies.
3. `src/proxy.ts` refreshes session cookies on every request and redirects unauthenticated `/dashboard/*` traffic to `/login`.
4. `src/app/dashboard/layout.tsx`, every dashboard page, and every private API route call `getAuthenticatedStaff()`, which validates the user via `supabase.auth.getUser()` and verifies an active row in `public.staff_members`.
5. Authenticated users who are **not** active rows in `public.staff_members` receive a `403` from API routes and see a "Staff access not provisioned" screen on dashboard pages.

---

## 11. RLS & Access Control Summary

Row-Level Security is enabled on all 5 tables. Direct `UPDATE` and `DELETE` privileges are revoked from `anon` and `authenticated` roles; mutations run solely inside carefully scoped `SECURITY DEFINER` RPC functions:

- **Anonymous (`anon`):**
  - Can insert valid `status = 'new'` requests via `public.create_service_request(...)` RPC (returns only `{ id, request_number, status, created_at }`) or direct insert policy with strict `WITH CHECK`.
  - Cannot `SELECT`, `UPDATE`, or `DELETE` `requests`, `providers`, `staff_members`, `assignments`, or `status_events`.
- **Authenticated Non-Staff:**
  - `public.is_active_staff()` returns `false`, so all `SELECT` queries return 0 rows and all staff RPCs raise `42501 UNAUTHORIZED_STAFF`.
- **Authenticated Active Staff:**
  - Can read operational tables.
  - Can transition statuses only via `public.transition_request_status(request_id, new_status)` (`FOR UPDATE` row lock, strict sequence `new → contacted → matched → closed`, atomic audit insert).
  - Can assign active providers only via `public.assign_provider_to_request(request_id, provider_id)` (`FOR UPDATE` + `FOR SHARE` row locks, rejects closed requests and inactive/missing providers, preserves history, atomic audit insert).

Because `is_active_staff()` and `current_staff_id()` are `SECURITY DEFINER` functions with `SET search_path = public, pg_temp`, policies referencing `staff_members` do not trigger recursive RLS evaluation.

---

## 12. Testing

```bash
npm test          # Run Vitest suite once
npm run typecheck # Run TypeScript strict type check
npm run lint      # Run ESLint
npm run build     # Run production Next.js build
```

For database-level RLS verification, run `supabase/verify_rls.sql` in Supabase SQL Editor.

---

## 13. Deployment (Vercel)

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the `request-intake-ops-console` directory into Vercel.
3. Configure Environment Variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`)*
   - `NEXT_PUBLIC_SITE_URL` *(your Vercel production URL, e.g. `https://your-app.vercel.app`)*
4. In Supabase Dashboard → **Authentication → URL Configuration**, add your Vercel URL to **Site URL** and **Redirect URLs**.
5. Deploy. Verify `/request` submits a real record, `/login` authenticates a provisioned staff account, and RLS policies remain enabled.

---

## 14. Known Limitations

- **Live Supabase Connected & Verified:** Schema, RLS policies, explicit `anon` RPC execute revokes, seed data, anonymous request intake (`REQ-2026-0104`), anonymous read/write denials, and the full authenticated staff workflow (34/34 assertions) have all been verified against the hosted Supabase project.
- **Deployment Pending:** Vercel production deployment has not been run yet — follow Section 13 above and set Vercel Root Directory to `request-intake-ops-console`.
- **Browser / E2E QA:** Verified via live HTTP/API & SSR E2E suites against hosted Supabase; visual screenshot QA in Chrome requires remote debugging (`chrome://inspect/#remote-debugging`) to be enabled.
- **No Distributed Rate Limiting Yet:** Public `POST /api/requests` validates strictly and prevents duplicate double-submit clicks in the UI, but distributed server-side rate limiting (e.g., Upstash Redis / Vercel WAF) is recommended before high-traffic production use.
- **No CSV Export / Staff Management UI:** Staff accounts are intentionally provisioned via Supabase Auth + SQL for stronger security and minimal attack surface.

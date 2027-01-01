# MondOps — Request Intake & Ops Console

**MondOps** is a full-stack service request intake and operations management platform built for **Mondovia Private Limited** using **Next.js (App Router)**, **TypeScript (strict mode)**, **Tailwind CSS v4**, **Supabase PostgreSQL**, **Supabase Auth**, **Zod**, **React Hook Form**, and **Vitest**.

- **Repository:** <https://github.com/riiyatomar/MondOps>
- **Live Production App:** <https://mond-ops-n8kv.vercel.app>
- **Public Request Form:** <https://mond-ops-n8kv.vercel.app/request>
- **Staff Operations Console:** <https://mond-ops-n8kv.vercel.app/login>

---

## 1. Project Overview

MondOps separates customer intake from internal operations on top of one relational PostgreSQL database secured by Row-Level Security (RLS):

1. **Public Customer Portal (`/request`)** — Allows customers to submit service requests without logging in, with client + server Zod validation, duplicate-submission protection, server-enforced initial status (`new`), and instant generation of a unique human-readable Request ID (`REQ-YYYY-XXXX`).
2. **Private Staff Operations Console (`/login`, `/dashboard`, `/dashboard/requests`, `/dashboard/requests/[id]`, `/dashboard/providers`)** — Restricted exclusively to explicitly provisioned active accounts in `public.staff_members`. Regular staff manage requests, assignments, and forward-only status transitions (`new → contacted → matched → closed`). Administrators additionally manage service providers (add, edit, activate, deactivate).

---

## 2. Complete Feature List

### Public Customer Experience
- Responsive customer request form (`/request`) with required field indicators and placeholders.
- Required fields: Full name, Phone number, Service type (predefined list), City / Area, Preferred date, Preferred language (`English` or `Hindi`). Optional field: Notes.
- Client-side validation (React Hook Form + Zod) and strict server-side revalidation (`.strict()` rejecting unknown/tampered keys such as `status`, `role`, or `id`).
- Disabled submit button, loading spinner, and synchronous in-flight ref lock to prevent duplicate submissions.
- Confirmation screen showing `"Your service request has been submitted successfully."` plus a copyable generated Request ID (`REQ-YYYY-XXXX`).
- Clear failure banner if validation or database insertion fails.

### Private Staff Operations Console
- Email/password login (`/login`) using Supabase Auth with cookie-based SSR sessions (`@supabase/ssr`).
- Public staff registration is disabled; unauthenticated visitors are redirected to `/login`, and authenticated non-staff users are blocked (`403` on API routes and a dedicated access-denied screen on dashboard pages).
- Logout endpoint (`POST /api/auth/logout`) clearing the authenticated session.
- **Overview Dashboard (`/dashboard`)** — Live status count cards (`Total`, `New`, `Contacted`, `Matched`, `Closed`, `Active Providers`) and latest 5 requests.
- **Service Requests Table (`/dashboard/requests`)** — Server-backed debounced search (request ID, name, phone), filters (status, service type, city/area), server-side pagination, status badges, loading skeletons, empty state, and error state.
- **Request Details (`/dashboard/requests/[id]`)** — Full customer details, generated Request ID, timestamps, strict forward-only next-status button with confirmation dialog, active-only provider assignment dropdown (smart-sorted by service type, area, and language), chronological audit timeline, and immutable assignment history (showing an `Inactive` badge on deactivated historical providers).
- **Admin-Only Provider Management (`/dashboard/providers`)** — Role-based access (`admin` vs `staff`), total/active/inactive counts, debounced search (name, phone, city/area), service type and availability filters, Add/Edit modal (separate City & optional Area mapped onto `city_area`), duplicate prevention (normalized phone digits + `service_type`), and soft activate/deactivate confirmation dialog (no physical deletes).

### Security & Integrity
- Row-Level Security (RLS) enabled on all 5 tables.
- Zero `SUPABASE_SERVICE_ROLE_KEY` usage at runtime; all staff queries and mutations run under the authenticated user's session.
- Transactional PL/pgSQL RPCs with `FOR UPDATE` / `FOR SHARE` row locking to prevent concurrent transition bypasses and race conditions during provider deactivation.
- Security response headers configured in `next.config.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`).

---

## 3. Technology Stack

- **Framework:** Next.js `16.5.3` (App Router) + React `19.3.1`
- **Language:** TypeScript `^5` (strict mode)
- **Styling & UI:** Tailwind CSS `4.3.x` (`@tailwindcss/postcss`), Radix UI primitives (`@radix-ui/react-dialog`, `@radix-ui/react-label`, `@radix-ui/react-slot`), `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `sonner`
- **Database & Auth:** Supabase PostgreSQL + Supabase Auth (`@supabase/supabase-js` `^2.121.0`, `@supabase/ssr` `^0.12.7`)
- **Validation & Forms:** Zod `^4.6.7` + React Hook Form `^7.94.0` (`@hookform/resolvers`)
- **Testing:** Vitest `^3.2.7`
- **Deployment:** Vercel (Root Directory: `request-intake-ops-console`)

---

## 4. Architecture Overview

```text
MondOps/
├── README.md                                   # Repository overview & Vercel root note
└── request-intake-ops-console/
    ├── .env.example                            # Public env var template (no secrets)
    ├── DECISIONS.md                            # Architectural & security decisions
    ├── README.md                               # This document
    ├── next.config.ts                          # Security headers config
    ├── postcss.config.mjs                      # Tailwind CSS v4 PostCSS plugin
    ├── vercel.json                             # Vercel framework configuration
    ├── vitest.config.ts                        # Vitest test configuration
    ├── supabase/
    │   ├── migrations/
    │   │   ├── 001_initial_schema.sql          # Tables, enum, sequence, indexes, triggers
    │   │   ├── 002_rls_and_rpcs.sql            # RLS policies, staff helpers, request RPCs
    │   │   └── 003_provider_management_rbac.sql # staff_members.role, admin RLS & provider RPCs
    │   ├── seed.sql                            # Idempotent sample providers & requests
    │   ├── verify_rls.sql                      # Rollback-safe RLS & lifecycle SQL checks
    │   └── verify_provider_rbac.sql            # Rollback-safe Admin/Staff RBAC SQL checks
    ├── src/
    │   ├── proxy.ts                            # Session cookie refresh & /dashboard auth redirect
    │   ├── app/
    │   │   ├── layout.tsx                      # Root layout, Geist fonts, Sonner toaster
    │   │   ├── globals.css                     # Tailwind CSS v4 theme tokens
    │   │   ├── page.tsx                        # Landing page
    │   │   ├── not-found.tsx                   # Branded 404 page
    │   │   ├── request/page.tsx                # Public customer request form
    │   │   ├── login/page.tsx                  # Staff email/password login
    │   │   ├── dashboard/
    │   │   │   ├── layout.tsx                  # Protected staff shell (verifies staff_members + role)
    │   │   │   ├── loading.tsx / page.tsx      # Overview metrics & recent requests
    │   │   │   ├── requests/
    │   │   │   │   ├── loading.tsx / page.tsx  # Server-backed requests table
    │   │   │   │   └── [id]/
    │   │   │   │       └── loading.tsx / page.tsx # Request details, timeline, history, controls
    │   │   │   └── providers/
    │   │   │       └── loading.tsx / page.tsx  # Provider Management (admin write / staff read-only)
    │   │   └── api/
    │   │       ├── auth/logout/route.ts        # POST: sign out
    │   │       ├── requests/route.ts           # POST (public create) & GET (staff list)
    │   │       ├── requests/[id]/route.ts      # GET (staff detail)
    │   │       ├── requests/[id]/status/route.ts   # PATCH (status transition RPC)
    │   │       ├── requests/[id]/assign/route.ts   # POST (provider assignment RPC)
    │   │       ├── requests/[id]/history/route.ts  # GET (assignments & audit events)
    │   │       ├── providers/route.ts          # GET (staff list + counts/role) & POST (admin create)
    │   │       ├── providers/[id]/route.ts     # GET (staff detail) & PATCH (admin edit)
    │   │       └── providers/[id]/status/route.ts  # PATCH (admin activate/deactivate)
    │   ├── components/
    │   │   ├── ui/                             # badge, button, card, dialog, input, label, select, skeleton, table, textarea
    │   │   ├── public-request-form.tsx
    │   │   ├── login-form.tsx
    │   │   ├── ops-shell.tsx
    │   │   ├── requests-table-client.tsx
    │   │   ├── request-detail-actions.tsx
    │   │   ├── request-timeline.tsx
    │   │   ├── providers-management-client.tsx
    │   │   ├── provider-form-dialog.tsx
    │   │   ├── status-badge.tsx
    │   │   ├── sign-out-button.tsx
    │   │   └── state-views.tsx
    │   ├── lib/
    │   │   ├── constants.ts                    # Service types, languages, lifecycle map
    │   │   ├── errors.ts                       # Safe RPC error -> HTTP status mapper
    │   │   ├── utils.ts                        # cn, date format, filter sanitizer, split/compose city_area
    │   │   ├── domain/request-rules.ts         # Pure status transition & assignment rules
    │   │   ├── validation/schemas.ts           # Zod client & server schemas
    │   │   └── supabase/                       # config.ts, client.ts, server.ts, auth.ts, data.ts
    │   └── types/database.ts                   # TypeScript types matching PostgreSQL schema
    └── tests/
        ├── api-routes.test.ts                  # Request API auth, Zod & error-mapping tests
        ├── provider-assignment.test.ts         # Active/inactive/closed/unauth assignment rules
        ├── provider-management.test.ts         # Admin/staff RBAC, duplicate & activate/deactivate tests
        ├── status-transitions.test.ts          # Forward/skip/backward/closed lifecycle & audit tests
        ├── supabase-config.test.ts             # Publishable & legacy anon key env handling tests
        └── validation-schemas.test.ts          # Zod strict schemas & filter sanitization tests
```

---

## 5. Database Schema

Five relational tables in `public`:

1. **`providers`** — `id` (UUID PK), `name`, `phone`, `service_type` (CHECK), `city_area`, `language` (`English` | `Hindi` | `Both`), `is_active` (default `true`), `created_at`, `updated_at` (added in migration `003`). Unique functional index `idx_providers_unique_phone_service` prevents duplicate normalized phone digits for the same `service_type`.
2. **`staff_members`** — `id` (UUID PK), `user_id` (unique FK → `auth.users`), `email` (unique), `full_name`, `role` (`staff` | `admin`, default `'staff'`, added in migration `003`), `is_active`, `created_at`.
3. **`requests`** — `id` (UUID PK), `request_number` (unique `REQ-YYYY-XXXX`), `name`, `phone`, `service_type` (CHECK), `city_area`, `preferred_date` (date), `language` (`English` | `Hindi`), `notes` (nullable), `status` (`request_status` enum, default `'new'`), `assigned_provider_id` (nullable FK → `providers` `ON DELETE RESTRICT`), `created_at`, `updated_at`.
4. **`assignments`** — `id` (UUID PK), `request_id` (FK → `requests`), `provider_id` (FK → `providers` `ON DELETE RESTRICT`), `assigned_by` (FK → `staff_members`), `assigned_at`. Append-only assignment history.
5. **`status_events`** — `id` (UUID PK), `request_id` (FK → `requests`), `event_type` (`request_created` | `status_changed` | `provider_assigned`), `old_status` (nullable), `new_status` (nullable), `provider_id` (nullable FK → `providers`), `actor_id` (nullable FK → `staff_members`), `created_at`, `metadata` (JSONB). Append-only audit log.

Triggers automatically generate `request_number` via `public.request_number_seq`, maintain `updated_at` on `requests` and `providers`, and insert a `request_created` audit event for every new request.

---

## 6. Local Installation & Execution

```bash
git clone https://github.com/riiyatomar/MondOps.git
cd MondOps/request-intake-ops-console
npm install
cp .env.example .env.local   # fill in your Supabase URL & publishable key
npm run dev
```

Local URLs:
- Landing page: <http://localhost:3000>
- Public request form: <http://localhost:3000/request>
- Staff login: <http://localhost:3000/login>
- Dashboard overview: <http://localhost:3000/dashboard>
- Service requests: <http://localhost:3000/dashboard/requests>
- Provider management: <http://localhost:3000/dashboard/providers>

---

## 7. Environment Variables

Configure these variable names in `.env.local` (local development) and Vercel Project Settings (production). Never commit real values or secret keys:

| Variable Name | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Hosted Supabase project URL (`https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes* | Supabase client-safe Publishable Key (`sb_publishable_...`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Fallback* | Legacy Supabase `anon` key (used only if `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is unset). |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Canonical origin (e.g., `http://localhost:3000` locally, `https://mond-ops-n8kv.vercel.app` in production). |

*\*Exactly one of `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is required. `SUPABASE_SERVICE_ROLE_KEY` is intentionally **not** used at runtime.*

---

## 8. Supabase Setup, Migration Order & Seed Instructions

1. Create a Supabase project at <https://supabase.com/dashboard>.
2. In **SQL Editor**, run these scripts **in exact order** (all are non-destructive and idempotent):
   1. `supabase/migrations/001_initial_schema.sql` — tables, enum, sequence, indexes, and triggers.
   2. `supabase/migrations/002_rls_and_rpcs.sql` — enables RLS on all 5 tables, creates `is_active_staff()` / `current_staff_id()`, revokes `PUBLIC`/`anon` privileges, defines request intake/transition/assignment RPCs.
   3. `supabase/migrations/003_provider_management_rbac.sql` — adds `staff_members.role` (default `'staff'`), `providers.updated_at`, unique normalized phone+service index, `current_staff_role()` / `is_admin_staff()`, Admin-only RLS policies on `providers`, and `admin_*_provider` RPCs.
   4. `supabase/seed.sql` — inserts 12 sample providers (10 active, 2 inactive) and 10 sample requests across all 4 statuses using fixed UUIDs and `ON CONFLICT (id) DO NOTHING`, and advances `request_number_seq` past `100`.
3. Optional verification scripts (both wrap tests in `BEGIN ... ROLLBACK` so no test rows remain):
   - `supabase/verify_rls.sql`
   - `supabase/verify_provider_rbac.sql`
4. In **Authentication → Sign In / Providers → Email**, keep Email sign-in enabled and disable **Allow new users to sign up**.
5. In **Authentication → URL Configuration**, set **Site URL** and **Redirect URLs** to include `https://mond-ops-n8kv.vercel.app` (and `http://localhost:3000` for local testing).

### Provisioning Staff & Designating the Initial Admin

1. In **Authentication → Users → Add user → Create new user** (enable **Auto Confirm User**), copy the user's UUID.
2. Add the staff record in **SQL Editor**:
   ```sql
   INSERT INTO public.staff_members (user_id, email, full_name, role, is_active)
   VALUES ('<AUTH_USER_UUID>', '<STAFF_EMAIL>', '<FULL_NAME>', 'staff', true)
   ON CONFLICT (user_id) DO NOTHING;
   ```
3. To promote an existing active staff member to **Admin** (migration `003` never auto-promotes existing staff):
   ```sql
   UPDATE public.staff_members
   SET role = 'admin'
   WHERE email = '<ADMIN_EMAIL>'
     AND is_active = true;
   ```

---

## 9. Authentication & Row-Level Security (RLS)

### Authentication Flow
1. Staff signs in at `/login` via `supabase.auth.signInWithPassword`.
2. `@supabase/ssr` persists session tokens in cookies.
3. `src/proxy.ts` refreshes cookies on every request and redirects unauthenticated `/dashboard/*` traffic to `/login?next=...`.
4. `src/app/dashboard/layout.tsx`, every dashboard page, and every private API route call `getAuthenticatedStaff()` (and `getAuthenticatedAdmin()` for Admin-only provider mutations), verifying `supabase.auth.getUser()` and reading the user's active row and `role` from `public.staff_members`.

### Access Control Matrix

| Role | `requests` | `providers` | `assignments` / `status_events` | `staff_members` |
| --- | --- | --- | --- | --- |
| **Anonymous (`anon`)** | Insert valid `status='new'` via `create_service_request` RPC (or strict `WITH CHECK`); no read/update/delete | No access (`42501`) | No access (`42501`) | No access (`42501`) |
| **Authenticated Non-Staff / Inactive** | `is_active_staff()` is `false` → 0 rows, RPCs rejected (`42501`) | 0 rows, RPCs rejected | 0 rows | 0 rows |
| **Regular Staff (`role = 'staff'`)** | `SELECT`; mutate strictly via `transition_request_status` & `assign_provider_to_request` RPCs | `SELECT` only; `INSERT`/`UPDATE`/`DELETE` blocked by RLS & RPCs (`403`) | `SELECT` only (written atomically by RPCs) | `SELECT` only |
| **Admin (`role = 'admin'`)** | Same as Regular Staff | `SELECT`, plus `INSERT`/`UPDATE` via RLS & `admin_*_provider` RPCs; **no `DELETE`** (soft deactivate only) | `SELECT` only | `SELECT` only |

All authorization helpers (`current_staff_id`, `is_active_staff`, `current_staff_role`, `is_admin_staff`) are `SECURITY DEFINER` SQL functions with `SET search_path = public, pg_temp` and `EXECUTE` explicitly revoked from `PUBLIC` and `anon`, preventing recursive RLS evaluation.

---

## 10. API Documentation

All private endpoints validate authentication via cookie session (`401 UNAUTHORIZED` when signed out, `403 FORBIDDEN` for non-staff, `403 ADMIN_REQUIRED` for non-admin mutations), validate inputs with Zod `.strict()`, and never leak stack traces or internal database errors.

| Method & Endpoint | Access | Description & Key Status Codes |
| --- | --- | --- |
| `POST /api/requests` | Public | Validates body with `createRequestServerSchema` (`.strict()`), calls `create_service_request` RPC, forces `status='new'`. Returns `201` `{ id, requestNumber, status, createdAt }`, `400` validation/JSON error, `503` if Supabase unconfigured. |
| `GET /api/requests` | Staff / Admin | Query params: `search`, `status`, `serviceType`, `cityArea`, `page`, `pageSize` (max 50). Returns `200` `{ items, total, page, pageSize, totalPages, cities }`. |
| `GET /api/requests/[id]` | Staff / Admin | Validates UUID. Returns `200` `{ request, assignments, events, providers }`, `400` invalid UUID, `404` not found. |
| `PATCH /api/requests/[id]/status` | Staff / Admin | Body: `{ status }`. Calls `transition_request_status` RPC (`new → contacted → matched → closed`). Returns `200` `{ request }`, `409` on invalid transition / closed request, `404` missing request. |
| `POST /api/requests/[id]/assign` | Staff / Admin | Body: `{ providerId }`. Calls `assign_provider_to_request` RPC. Returns `200` `{ assignment }`, `409` on closed request / inactive provider / duplicate assignment, `404` missing request or provider. |
| `GET /api/requests/[id]/history` | Staff / Admin | Returns `200` `{ assignments, events }` for the specified request UUID. |
| `GET /api/providers` | Staff / Admin | Optional params: `search`, `serviceType`, `status` (`all`/`active`/`inactive`), `activeOnly` (`true`/`false`). Returns `200` `{ providers, counts, role }`. |
| `POST /api/providers` | **Admin only** | Body: `{ name, phone, serviceType, city, area?, language, isActive? }`. Calls `admin_create_provider` RPC. Returns `201` `{ provider }`, `400` validation, `403` non-admin, `409` duplicate phone + service. |
| `GET /api/providers/[id]` | Staff / Admin | Validates UUID. Returns `200` `{ provider }`, `400` bad UUID, `404` not found. |
| `PATCH /api/providers/[id]` | **Admin only** | Body: `{ name, phone, serviceType, city, area?, language }`. Calls `admin_update_provider` RPC. Returns `200` `{ provider }`, `400` validation, `403` non-admin, `404` not found, `409` duplicate. |
| `PATCH /api/providers/[id]/status` | **Admin only** | Body: `{ isActive: boolean }`. Calls `admin_set_provider_active` RPC. Returns `200` `{ provider }`, `403` non-admin, `404` not found. |
| `POST /api/auth/logout` | Any | Signs out the server-side Supabase session. Returns `200` `{ ok: true }`. |

---

## 11. Testing & Verification

### Commands

```bash
cd request-intake-ops-console
npm run typecheck   # TypeScript strict check (tsc --noEmit)
npm run lint        # ESLint
npm test            # Vitest unit & route-handler test suite
npm run build       # Production Next.js build
```

### Actual Recorded Results

Latest full run after implementing Migration `003` and Provider Management (commit `8aec308`):
- `npm run typecheck`: **PASS** (0 errors)
- `npm run lint`: **PASS** (0 errors, 0 warnings)
- `npm run build`: **PASS** (Next.js `16.5.3` Turbopack; all static, dynamic, API, and Proxy routes compiled with 0 CSS warnings)
- `npm test` (`vitest run`, v3.2.7): **PASS — 6 test files, 47 tests passed**
  - `tests/status-transitions.test.ts` — **10 passed** (allowed forward transitions, skip/backward/reopen rejections, audit event creation, unauth/inactive staff, missing request)
  - `tests/provider-assignment.test.ts` — **8 passed** (active assignment + audit event, reassignment preserving `previous_provider_id`, missing/inactive/duplicate provider, closed request, unauth/inactive staff)
  - `tests/provider-management.test.ts` — **9 passed** (city/area helpers, anon `401`, regular staff `403`, admin create `201`, duplicate `409`, invalid/tampered payload `400`, admin edit `200`, deactivate/reactivate `200`, inactive blocked / reactivated allowed for assignment)
  - `tests/api-routes.test.ts` — **11 passed** (public intake `201`, `.strict()` tampering `400`, unconfigured `503`, `401`/`403` auth guards, `409` RPC error mapping, non-leaking `500`)
  - `tests/validation-schemas.test.ts` — **6 passed** (intake validation, `.strict()`, UUID/status/assign schemas, pagination coercion, PostgREST filter sanitization)
  - `tests/supabase-config.test.ts` — **3 passed** (Publishable Key, legacy anon fallback, missing env handling)

### Prior Live Hosted Supabase Verification
- **Public & Security Probes:** Verified all 5 tables exist and deny anonymous `SELECT`/`PATCH`/`DELETE` (`401 42501`), anonymous tampered `INSERT` rejected by RLS (`401 42501`), and all 4 staff helper/mutation RPCs reject `anon` at PostgreSQL privilege layer (`401 42501 permission denied for function`).
- **Live E2E Customer + Staff Run (34/34 assertions passed prior to Migration `003`):** Submitted `REQ-2026-0104` via `POST /api/requests` (`201`), verified staff login, dashboard access, 12 seeded providers + 11 requests, search/filter/pagination, inactive/missing/duplicate assignment rejections, two active assignments with history preserved, full `new → contacted → matched → closed` lifecycle, invalid/backward/reopen/closed-reassign rejections, 6 recorded audit events, refresh persistence, logout (`401`/`307`), and re-login.

---

## 12. Known Limitations

- **Migration `003` Live E2E Status:** The Admin-only Provider Management module and Migration `003` are verified by unit/route tests (47/47), `typecheck`, `lint`, and `next build`, and accompanied by `supabase/verify_provider_rbac.sql`. Confirm Migration `003` and initial admin promotion have been executed on your hosted Supabase project if not already run.
- **No Distributed Rate Limiting:** `POST /api/requests` enforces strict Zod validation and client-side duplicate-submission guards, but distributed rate limiting (e.g., Vercel WAF / Upstash Redis) is recommended before high-traffic exposure.
- **No Visual Screenshot QA via Automated Browser:** Chrome remote debugging (`DevToolsActivePort`) was unavailable during agent QA runs; visual responsiveness should be verified directly on desktop and mobile browsers.
- **Dev-Only Dependency Notices:** `npm audit --omit=dev` reports **0 production vulnerabilities**. `npm audit` reports 3 dev-only notices tied to `vitest@3.2.7` / `tinypool` / `@vitest/mocker` (pinned because Vitest 5 hit a Windows `rolldown` native-binding issue in the local environment).
- **No CSV Export or Staff Management UI:** Staff provisioning and admin promotion are intentionally performed via Supabase Dashboard + SQL for minimal attack surface.

---

## 13. Walkthrough Recording

- **Recording URL:** [Watch MondOps Walkthrough](https://drive.google.com/file/d/1sb_N-lS8l89vvyPuPTM1QDcBaGRqEtwG/view?usp=sharing)

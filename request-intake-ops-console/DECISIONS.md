# Engineering Decisions — MondOps (Request Intake & Ops Console)

- **Repository:** <https://github.com/riiyatomar/MondOps>
- **Live Production URL:** <https://mond-ops-n8kv.vercel.app>

---

## 1. Framework & Database Choices and Trade-offs

- **Next.js `16.5.3` (App Router) + TypeScript (strict):** Co-locates server-rendered operational pages, public intake pages, and validated API Route Handlers in one maintainable codebase with strict compile-time typing. *Trade-off:* Uses Next.js 16's `src/proxy.ts` convention instead of legacy `middleware.ts`.
- **Supabase PostgreSQL + Supabase Auth:** Provides real relational integrity (foreign keys, enums, sequences, triggers, indexes), native Row-Level Security (RLS), transactional PL/pgSQL RPC functions, and cookie-based SSR auth without maintaining a separate backend service. *Trade-off:* Schema changes are managed as ordered SQL migrations run against Supabase rather than an ORM like Prisma.
- **Tailwind CSS v4 (`@tailwindcss/postcss`) + Radix UI primitives (`dialog`, `label`, `slot`):** Lightweight, accessible components with clean SaaS styling and minimal dependency overhead. *Trade-off:* Used a styled accessible native `<select>` (`NativeSelect`) instead of a custom Radix Select popover to simplify mobile pickers, keyboard navigation, and React Hook Form registration.
- **Zod v4 + React Hook Form:** Shares identical validation semantics across client and server while `.strict()` rejects unknown or tampered keys (`status`, `role`, `id`).
- **Vitest `3.2.7`:** Fast TypeScript-native test runner. *Trade-off:* Pinned to Vitest 3 after Vitest 5 encountered a Windows optional-dependency bug in `rolldown`; `npm audit --omit=dev` remains **0 vulnerabilities**.

---

## 2. Database Design & Relationships

- **`providers`:** Stores `id`, `name`, `phone`, `service_type` (CHECK constraint), `city_area`, `language` (`English` | `Hindi` | `Both`), `is_active`, `created_at`, and `updated_at` (migration `003`). A unique functional index (`idx_providers_unique_phone_service`) prevents duplicate normalized phone digits for the same `service_type` while still allowing one phone to serve a different service type.
- **`staff_members`:** Stores `id`, `user_id` (unique FK → `auth.users`), `email` (unique), `full_name`, `role` (`'staff'` | `'admin'`, default `'staff'`, migration `003`), `is_active`, and `created_at`. Only explicitly provisioned active rows grant access to the console.
- **`requests`:** Uses a PostgreSQL enum `request_status` (`new`, `contacted`, `matched`, `closed`) and a sequence `request_number_seq` (`REQ-YYYY-XXXX`) generated inside a `BEFORE INSERT` trigger so clients can never spoof IDs. `assigned_provider_id` is a nullable FK → `providers` (`ON DELETE RESTRICT`) storing the current provider for fast table joins.
- **`assignments`:** Append-only history table (`request_id`, `provider_id`, `assigned_by`, `assigned_at`) so reassignments never overwrite prior assignment records.
- **`status_events`:** Append-only audit table (`request_id`, `event_type`, `old_status`, `new_status`, `provider_id`, `actor_id`, `created_at`, `metadata` JSONB). System-generated `request_created` events have `actor_id = NULL` and are inserted by the `AFTER INSERT` trigger on `requests`.
- **Indexes:** B-tree and functional indexes (`status`, `service_type`, `lower(city_area)`, `lower(name)`, `phone`, `created_at DESC`, `preferred_date`, foreign keys, and `(user_id, is_active, role)`) support efficient server-side filtering and pagination.

---

## 3. Status Transition & Assignment Design

- **Strict Forward-Only Lifecycle:** `new → contacted → matched → closed`. No skipping, no backward transitions, no reopening closed requests, and no reassigning closed requests.
- **Database-Level Atomic RPCs:** Direct `UPDATE` and `DELETE` grants on `requests` are revoked from `anon` and `authenticated`. All status changes and assignments run inside `transition_request_status` and `assign_provider_to_request` RPCs, ensuring the state change, `assignments` insert (when assigning), and `status_events` audit entry succeed or roll back together.
- **Concurrency Safety:** `transition_request_status` locks the request row `FOR UPDATE`. `assign_provider_to_request` locks the request `FOR UPDATE` and the provider `FOR SHARE` so a concurrent deactivation or closure cannot bypass validation.
- **Smart Matching Without Extra Tables:** Assignment dropdowns list active providers only and prioritize matching `service_type`, `city_area`, and `language`.
- **Mirror Domain Rules for Unit Testing:** Pure rule functions in `src/lib/domain/request-rules.ts` mirror the PostgreSQL RPC checks so Vitest exercises every transition, assignment, and audit edge case deterministically.

---

## 4. Security & RLS Decisions

- **No `SUPABASE_SERVICE_ROLE_KEY` at Runtime:** All server-side operations use `@supabase/ssr` with the authenticated user's session cookies and the client-safe `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (falling back to legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`). PostgreSQL RLS enforces access control directly.
- **Non-Recursive `SECURITY DEFINER` Helpers:** `current_staff_id()`, `is_active_staff()`, `current_staff_role()`, and `is_admin_staff()` use `SET search_path = public, pg_temp` with `EXECUTE` explicitly revoked from `PUBLIC` and `anon` and granted only to `authenticated`.
- **Narrow Public Intake RPC:** Anonymous users must submit a request and receive its generated `request_number` without gaining `SELECT` access on `requests`. `create_service_request(...)` validates all fields, forces `status = 'new'`, inserts the row, and returns only `{ id, request_number, status, created_at }`.
- **Defense-in-Depth Auth Layers:** `src/proxy.ts` refreshes cookies and redirects unauthenticated `/dashboard/*` traffic; every layout, Server Component, and private API route verifies `supabase.auth.getUser()` and `staff_members` membership/role on the server; PostgreSQL RLS and RPC guards enforce the same boundary at the database layer.
- **Hardened Helpers & Headers:** `login-form.tsx` restricts `next` redirects to `/dashboard` or `/dashboard/*` (blocking protocol/backslash tricks), `sanitizePostgrestFilterTerm` strips PostgREST filter delimiters, and `next.config.ts` sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.

---

## 5. Additional Admin-Only Provider Management & RBAC (Migration `003`)

- **Role Column Defaulting to `'staff'`:** Added `staff_members.role` (`staff` | `admin`, default `'staff'`) so existing staff retain operational access without auto-promotion. Initial admin designation is performed manually via SQL (`UPDATE public.staff_members SET role = 'admin' WHERE email = '<ADMIN_EMAIL>' AND is_active = true;`).
- **Admin-Only Mutations:** Enforced at three layers — `getAuthenticatedAdmin()` (`403 ADMIN_REQUIRED`), RLS policies (`providers_admin_insert`, `providers_admin_update` using `public.is_admin_staff()`), and `SECURITY DEFINER` RPCs (`admin_create_provider`, `admin_update_provider`, `admin_set_provider_active`).
- **No Physical Deletes:** `DELETE` is revoked from `anon` and `authenticated` on `providers`. Deactivating a provider preserves historical assignments (displayed with an `Inactive` badge on `/dashboard/requests/[id]`) while blocking new assignments until reactivated.
- **City / Area Compatibility:** Preserved the existing `providers.city_area` column untouched. `splitCityArea` and `composeCityArea` expose separate **City** (required) and **Area** (optional) fields in the UI without breaking existing schemas, seeds, or queries.

---

## 6. AI-Tool Usage

- **ChatGPT:** Used for assignment breakdown, planning, requirement cross-checking, and reviewing engineering/documentation trade-offs.
- **Antigravity:** Used as the agentic coding environment for project scaffolding, SQL migration/RLS/RPC authoring, Next.js/TypeScript/React implementation, Tailwind v4 PostCSS debugging, API hardening, automated Vitest test authoring, live verification scripts, and documentation updates.
- All code, migrations, security policies, and live verification outputs were reviewed and structured to be directly explainable in a technical interview.

---

## 7. Features Skipped & Known Limitations

- **Skipped (outside core scope):** CSV export, duplicate customer request warnings, in-app staff account creation/promotion UI, and automated email/SMS notifications.
- **Deferred for High-Traffic Production:** Distributed server-side rate limiting (e.g., Vercel WAF / Upstash Redis) on public `POST /api/requests`; currently guarded by client-side in-flight submission locks and strict Zod validation.
- **Visual Browser Automation:** Automated screenshot QA in Chrome was skipped because Chrome remote debugging (`DevToolsActivePort`) was unavailable; live verification was executed via HTTP/SSR/PostgREST/API suites and Vitest.
- **No Secrets Committed:** Credentials, API keys, and demo passwords are never stored in Git or documentation.

---

## 8. Submission Details

- **Time spent:** `~7–8 hours` *(as recorded by project owner)*
- **Repository:** <https://github.com/riiyatomar/MondOps>
- **Live Vercel Deployment:** <https://mond-ops-n8kv.vercel.app>
- **Demo Staff / Admin Credentials:** `[Share privately with evaluators — never commit real passwords to Git]`
- **Walkthrough Recording URL:** `[PLACEHOLDER — ADD RECORDING LINK BEFORE SUBMISSION]`

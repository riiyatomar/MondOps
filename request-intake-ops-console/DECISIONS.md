# Engineering Decisions — MondOps (Request Intake & Ops Console)

## 1. Framework & Database Choice

- **Next.js (App Router) + TypeScript (strict):** Co-locates server-rendered operational pages, public intake pages, and validated API Route Handlers in one maintainable codebase with strict compile-time typing.
- **Supabase PostgreSQL + Supabase Auth:** Provides real relational integrity (foreign keys, enums, sequences, triggers, indexes), native Row-Level Security (RLS), transactional PL/pgSQL RPC functions, and cookie-based SSR authentication without needing a separate backend service.
- **Tailwind CSS + Radix UI primitives:** Clean, accessible, lightweight UI components with minimal dependency overhead and responsive SaaS aesthetics.
- **Zod + React Hook Form:** Shares identical validation semantics between client and server while ensuring the server strictly rejects unknown or tampered fields (`.strict()`).
- **Vitest:** Fast TypeScript-native test runner aligned with our Node 24 runtime.

## 2. Key Architectural Decisions

- **No `SUPABASE_SERVICE_ROLE_KEY` at Runtime:** All staff operations use the authenticated user's session cookies through `@supabase/ssr`. This guarantees every query and mutation is actually constrained by PostgreSQL RLS rather than bypassed in application code.
- **Atomic RPCs Instead of Direct Table Updates:** Direct `UPDATE` and `DELETE` grants are revoked from `anon` and `authenticated`. Status transitions and provider assignments go exclusively through `transition_request_status` and `assign_provider_to_request` RPC functions, preventing callers from skipping states, mutating closed requests, or omitting audit logs.
- **Public Intake via Narrow `SECURITY DEFINER` RPC:** Anonymous visitors must be able to submit a request *and* receive the generated `request_number`, without having `SELECT` access on `public.requests`. Calling `create_service_request(...)` validates all fields, forces `status = 'new'`, inserts the row (triggering the `request_created` audit event), and returns only `{ id, request_number, status, created_at }`.
- **Non-Recursive RLS Helpers:** `public.is_active_staff()` and `public.current_staff_id()` are `SECURITY DEFINER` SQL functions with `SET search_path = public, pg_temp` and `EXECUTE` granted only to `authenticated`. Because they bypass RLS internally when reading `staff_members`, policies on `staff_members` and operational tables cannot enter infinite recursion.
- **Row-Level Locking Against Races:** `transition_request_status` locks the request row `FOR UPDATE`, and `assign_provider_to_request` locks the request `FOR UPDATE` and provider `FOR SHARE`. This prevents concurrent staff requests from bypassing transition rules or assigning a provider that is being deactivated simultaneously.
- **Next.js 16 `proxy.ts`:** Uses Next.js 16's `proxy.ts` convention to refresh Supabase session cookies and redirect unauthenticated `/dashboard/*` traffic to `/login`. Every dashboard layout, Server Component, and API route still performs full server-side `getUser()` + `staff_members` checks as defense in depth.

## 3. Database Design Decisions

- `request_status` PostgreSQL enum (`new`, `contacted`, `matched`, `closed`) enforces valid states at the column level.
- `request_number_seq` sequence generates collision-free human-readable IDs (`REQ-YYYY-XXXX`) inside a `BEFORE INSERT` trigger so clients can never spoof request numbers.
- `assignments` is append-only (preserving full reassignment history) while `requests.assigned_provider_id` stores the current provider for fast list rendering and joins.
- `status_events` is append-only with `JSONB metadata`, capturing creation (`actor_id = NULL`), status transitions, and provider assignments (including `previous_provider_id`).
- Functional indexes (`lower(city_area)`, `lower(name)`) plus B-tree indexes on `status`, `service_type`, `created_at DESC`, `preferred_date`, and foreign keys support efficient server-side filtering and pagination.

## 4. Audit Logging Implementation

- `AFTER INSERT` trigger `trg_requests_after_insert_audit` logs `request_created` for every newly inserted request (via RPC, API, or seed).
- `transition_request_status` writes `status_changed` inside the same transaction as the status update.
- `assign_provider_to_request` writes `provider_assigned` inside the same transaction as the assignment insert and request update.
- If any validation or constraint fails, PostgreSQL rolls back the entire transaction so state and audit log never diverge.

## 5. AI Tools Used

- Built with assistance from an AI coding agent (**Antigravity / Gemini**) for scaffolding, SQL migration/RLS design, TypeScript/React implementation, unit test authoring, and documentation.
- All code, migrations, and security rules were structured for clear interview walkthrough and verification.

## 6. Trade-offs & Deferred Items

- **Native `<select>` vs Custom Radix Select:** Used a styled accessible native `<select>` (`NativeSelect`) for zero-friction mobile pickers, React Hook Form registration, and keyboard accessibility while using Radix UI for dialogs, labels, and separators.
- **No In-App Rate Limiting:** Deferred distributed rate limiting (e.g., Upstash Redis / Vercel WAF) to keep core dependencies minimal; UI prevents duplicate submissions with an in-flight ref lock and disabled button.
- **No Live Credentials in Repo:** Live Supabase connection, `verify_rls.sql` execution against a hosted database, and Vercel deployment were not fabricated and must be completed using your project credentials.
- **Optional Features Skipped/Included:** Included lightweight dashboard status count cards and smart provider matching order (priority sorting by service type, area, and language) since they required zero extra dependencies and stayed cleanly within the core data model. Skipped CSV export and duplicate-request warnings to prioritize core correctness and security.

## 7. Provider Management & Role-Based Access Control (Migration 003)

- **Role Column Defaulting to `'staff'`:** Added `staff_members.role` (`CHECK (role IN ('staff', 'admin')) DEFAULT 'staff'`) so all existing staff keep operational access without auto-promotion to admin. Initial admin designation is performed explicitly via SQL in Supabase Dashboard.
- **Defense-in-Depth Admin Enforcement:** Admin-only mutations are enforced simultaneously by: (1) Next.js server helper `getAuthenticatedAdmin()` (`403 ADMIN_REQUIRED`), (2) PostgreSQL RLS policies (`providers_admin_insert`, `providers_admin_update` checking non-recursive `public.is_admin_staff()`), and (3) `SECURITY DEFINER` RPCs (`admin_create_provider`, `admin_update_provider`, `admin_set_provider_active`) with `REVOKE ALL FROM PUBLIC, anon`.
- **Soft Activation Only (No Physical Deletes):** `DELETE` is revoked from `anon` and `authenticated` on `providers`. Deactivating a provider preserves every historical assignment and audit record while blocking new assignments via `assign_provider_to_request`.
- **City / Area Compatibility:** The existing `providers.city_area` column is preserved untouched. `splitCityArea` / `composeCityArea` present separate **City** (required) and **Area** (optional) fields in the UI without breaking existing schemas, seeds, or joins.
- **Duplicate Prevention:** Normalized phone digits + `service_type` are checked inside both RPCs and enforced by the unique functional index `idx_providers_unique_phone_service` (one phone number can still serve a different service type).

## 8. Details to Fill In Before Submission

- **Time spent:** `[REPLACE WITH ACTUAL HOURS SPENT]`
- **Supabase Project URL / Ref:** `[REPLACE AFTER CREATING PROJECT]`
- **Live Vercel Deployment URL:** `[REPLACE AFTER DEPLOYING TO VERCEL]`
- **Demo Staff Credentials (share securely if requested by evaluator):** `[DO NOT COMMIT REAL PASSWORDS]`

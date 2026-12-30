-- =============================================================================
-- Migration 001: Initial Schema for Request Intake & Ops Console
-- Mondovia Private Limited
-- =============================================================================

-- Enable pgcrypto for gen_random_uuid() (available by default in Supabase)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- Enum for strict request status lifecycle
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'request_status') THEN
    CREATE TYPE public.request_status AS ENUM (
      'new',
      'contacted',
      'matched',
      'closed'
    );
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- Sequence for human-readable request numbers (e.g. REQ-2026-0001)
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.request_number_seq
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

-- -----------------------------------------------------------------------------
-- Table 1: providers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  phone text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 7 AND 20),
  service_type text NOT NULL CHECK (
    service_type IN (
      'Plumbing',
      'Electrical',
      'AC Repair',
      'Cleaning',
      'Carpentry',
      'Appliance Repair'
    )
  ),
  city_area text NOT NULL CHECK (char_length(btrim(city_area)) BETWEEN 2 AND 120),
  language text NOT NULL CHECK (language IN ('English', 'Hindi', 'Both')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Table 2: staff_members
-- Only explicitly provisioned active rows grant access to the Ops Console.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE CHECK (position('@' IN email) > 1),
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Table 3: requests
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number text NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  phone text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 7 AND 20),
  service_type text NOT NULL CHECK (
    service_type IN (
      'Plumbing',
      'Electrical',
      'AC Repair',
      'Cleaning',
      'Carpentry',
      'Appliance Repair'
    )
  ),
  city_area text NOT NULL CHECK (char_length(btrim(city_area)) BETWEEN 2 AND 120),
  preferred_date date NOT NULL,
  language text NOT NULL CHECK (language IN ('English', 'Hindi')),
  notes text NULL CHECK (notes IS NULL OR char_length(notes) <= 1000),
  status public.request_status NOT NULL DEFAULT 'new',
  assigned_provider_id uuid NULL REFERENCES public.providers (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Table 4: assignments (immutable history of provider assignments)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.requests (id) ON DELETE CASCADE,
  provider_id uuid NOT NULL REFERENCES public.providers (id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES public.staff_members (id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Table 5: status_events (append-only audit log)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.status_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.requests (id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (
    event_type IN ('request_created', 'status_changed', 'provider_assigned')
  ),
  old_status text NULL CHECK (
    old_status IS NULL OR old_status IN ('new', 'contacted', 'matched', 'closed')
  ),
  new_status text NULL CHECK (
    new_status IS NULL OR new_status IN ('new', 'contacted', 'matched', 'closed')
  ),
  provider_id uuid NULL REFERENCES public.providers (id) ON DELETE SET NULL,
  actor_id uuid NULL REFERENCES public.staff_members (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- -----------------------------------------------------------------------------
-- Indexes for filtering, sorting, joins, and pagination
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_requests_status ON public.requests (status);
CREATE INDEX IF NOT EXISTS idx_requests_service_type ON public.requests (service_type);
CREATE INDEX IF NOT EXISTS idx_requests_city_area ON public.requests (lower(city_area));
CREATE INDEX IF NOT EXISTS idx_requests_created_at_desc ON public.requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_preferred_date ON public.requests (preferred_date);
CREATE INDEX IF NOT EXISTS idx_requests_assigned_provider ON public.requests (assigned_provider_id);
CREATE INDEX IF NOT EXISTS idx_requests_name_lower ON public.requests (lower(name));
CREATE INDEX IF NOT EXISTS idx_requests_phone ON public.requests (phone);

CREATE INDEX IF NOT EXISTS idx_providers_active_service ON public.providers (is_active, service_type);
CREATE INDEX IF NOT EXISTS idx_providers_city_area ON public.providers (lower(city_area));

CREATE INDEX IF NOT EXISTS idx_staff_members_user_active ON public.staff_members (user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_assignments_request_assigned_at ON public.assignments (request_id, assigned_at DESC);
CREATE INDEX IF NOT EXISTS idx_assignments_provider ON public.assignments (provider_id);

CREATE INDEX IF NOT EXISTS idx_status_events_request_created_at ON public.status_events (request_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_status_events_actor ON public.status_events (actor_id);

-- -----------------------------------------------------------------------------
-- Trigger helpers
-- -----------------------------------------------------------------------------

-- Generate unique human-readable request_number when omitted
CREATE OR REPLACE FUNCTION public.generate_request_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN 'REQ-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('public.request_number_seq')::text, 4, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.generate_request_number() FROM PUBLIC;

-- Automatically assign request_number if null/blank on insert
CREATE OR REPLACE FUNCTION public.requests_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.request_number IS NULL OR btrim(NEW.request_number) = '' THEN
    NEW.request_number := public.generate_request_number();
  END IF;
  NEW.name := btrim(NEW.name);
  NEW.phone := btrim(NEW.phone);
  NEW.city_area := btrim(NEW.city_area);
  IF NEW.notes IS NOT NULL THEN
    NEW.notes := NULLIF(btrim(NEW.notes), '');
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.requests_before_insert() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_requests_before_insert ON public.requests;
CREATE TRIGGER trg_requests_before_insert
  BEFORE INSERT ON public.requests
  FOR EACH ROW
  EXECUTE FUNCTION public.requests_before_insert();

-- Automatically keep updated_at current on updates
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_requests_set_updated_at ON public.requests;
CREATE TRIGGER trg_requests_set_updated_at
  BEFORE UPDATE ON public.requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically record a system-generated audit event for every newly created request
CREATE OR REPLACE FUNCTION public.requests_after_insert_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.status_events (
    request_id,
    event_type,
    old_status,
    new_status,
    provider_id,
    actor_id,
    metadata
  ) VALUES (
    NEW.id,
    'request_created',
    NULL,
    NEW.status::text,
    NEW.assigned_provider_id,
    NULL,
    jsonb_build_object(
      'request_number', NEW.request_number,
      'service_type', NEW.service_type,
      'city_area', NEW.city_area,
      'source', 'public_intake'
    )
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.requests_after_insert_audit() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_requests_after_insert_audit ON public.requests;
CREATE TRIGGER trg_requests_after_insert_audit
  AFTER INSERT ON public.requests
  FOR EACH ROW
  EXECUTE FUNCTION public.requests_after_insert_audit();

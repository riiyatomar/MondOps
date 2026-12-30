-- =============================================================================
-- Migration 002: Row-Level Security Policies & Transactional RPC Functions
-- Mondovia Private Limited
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Staff authorization helper functions (SECURITY DEFINER to avoid recursive RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_staff_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT sm.id
  FROM public.staff_members sm
  WHERE sm.user_id = auth.uid()
    AND sm.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_members sm
    WHERE sm.user_id = auth.uid()
      AND sm.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.current_staff_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_staff_id() TO authenticated;

REVOKE ALL ON FUNCTION public.is_active_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_staff() TO authenticated;

-- -----------------------------------------------------------------------------
-- Enable Row-Level Security on ALL tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_events ENABLE ROW LEVEL SECURITY;

-- Force RLS even for table owners where appropriate (note: SECURITY DEFINER
-- functions owned by postgres/migration role still work as designed)
-- We keep standard ENABLE ROW LEVEL SECURITY so SECURITY DEFINER helpers and
-- Supabase service/admin provisioning scripts function predictably.

-- -----------------------------------------------------------------------------
-- Table grants (defense in depth alongside RLS policies)
-- -----------------------------------------------------------------------------
REVOKE ALL ON TABLE public.requests FROM anon, authenticated;
REVOKE ALL ON TABLE public.providers FROM anon, authenticated;
REVOKE ALL ON TABLE public.staff_members FROM anon, authenticated;
REVOKE ALL ON TABLE public.assignments FROM anon, authenticated;
REVOKE ALL ON TABLE public.status_events FROM anon, authenticated;

-- Anonymous users may only insert requests (no select/update/delete)
GRANT INSERT ON TABLE public.requests TO anon;

-- Authenticated users get minimal table privileges; RLS restricts reads to
-- active staff, and mutations go strictly through transactional RPC functions.
GRANT SELECT, INSERT ON TABLE public.requests TO authenticated;
GRANT SELECT ON TABLE public.providers TO authenticated;
GRANT SELECT ON TABLE public.staff_members TO authenticated;
GRANT SELECT ON TABLE public.assignments TO authenticated;
GRANT SELECT ON TABLE public.status_events TO authenticated;

-- -----------------------------------------------------------------------------
-- RLS Policies: requests
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "requests_anon_insert" ON public.requests;
CREATE POLICY "requests_anon_insert"
  ON public.requests
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'new'::public.request_status
    AND assigned_provider_id IS NULL
    AND service_type IN (
      'Plumbing',
      'Electrical',
      'AC Repair',
      'Cleaning',
      'Carpentry',
      'Appliance Repair'
    )
    AND language IN ('English', 'Hindi')
    AND char_length(btrim(name)) BETWEEN 2 AND 120
    AND char_length(btrim(phone)) BETWEEN 7 AND 20
    AND char_length(btrim(city_area)) BETWEEN 2 AND 120
  );

DROP POLICY IF EXISTS "requests_staff_select" ON public.requests;
CREATE POLICY "requests_staff_select"
  ON public.requests
  FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- Intentionally NO UPDATE or DELETE policy for anon/authenticated on requests.
-- Status changes and provider assignments must execute via transactional RPCs.

-- -----------------------------------------------------------------------------
-- RLS Policies: providers
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "providers_staff_select" ON public.providers;
CREATE POLICY "providers_staff_select"
  ON public.providers
  FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- -----------------------------------------------------------------------------
-- RLS Policies: staff_members
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "staff_members_staff_select" ON public.staff_members;
CREATE POLICY "staff_members_staff_select"
  ON public.staff_members
  FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- -----------------------------------------------------------------------------
-- RLS Policies: assignments
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "assignments_staff_select" ON public.assignments;
CREATE POLICY "assignments_staff_select"
  ON public.assignments
  FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- -----------------------------------------------------------------------------
-- RLS Policies: status_events
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "status_events_staff_select" ON public.status_events;
CREATE POLICY "status_events_staff_select"
  ON public.status_events
  FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

-- =============================================================================
-- Transactional RPC 1: Public Request Submission
-- Allows anonymous visitors to submit a valid request and receive ONLY the
-- generated request identifier without granting SELECT access on `requests`.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.create_service_request(
  p_name text,
  p_phone text,
  p_service_type text,
  p_city_area text,
  p_preferred_date date,
  p_language text,
  p_notes text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  request_number text,
  status public.request_status,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_name text := btrim(COALESCE(p_name, ''));
  v_phone text := btrim(COALESCE(p_phone, ''));
  v_service_type text := btrim(COALESCE(p_service_type, ''));
  v_city_area text := btrim(COALESCE(p_city_area, ''));
  v_language text := btrim(COALESCE(p_language, ''));
  v_notes text := NULLIF(btrim(COALESCE(p_notes, '')), '');
  v_row public.requests%ROWTYPE;
BEGIN
  IF char_length(v_name) < 2 OR char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'INVALID_NAME' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_phone) < 7 OR char_length(v_phone) > 20 THEN
    RAISE EXCEPTION 'INVALID_PHONE' USING ERRCODE = '22023';
  END IF;

  IF v_service_type NOT IN (
    'Plumbing',
    'Electrical',
    'AC Repair',
    'Cleaning',
    'Carpentry',
    'Appliance Repair'
  ) THEN
    RAISE EXCEPTION 'INVALID_SERVICE_TYPE' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_city_area) < 2 OR char_length(v_city_area) > 120 THEN
    RAISE EXCEPTION 'INVALID_CITY_AREA' USING ERRCODE = '22023';
  END IF;

  IF p_preferred_date IS NULL THEN
    RAISE EXCEPTION 'INVALID_PREFERRED_DATE' USING ERRCODE = '22023';
  END IF;

  IF v_language NOT IN ('English', 'Hindi') THEN
    RAISE EXCEPTION 'INVALID_LANGUAGE' USING ERRCODE = '22023';
  END IF;

  IF v_notes IS NOT NULL AND char_length(v_notes) > 1000 THEN
    RAISE EXCEPTION 'INVALID_NOTES' USING ERRCODE = '22023';
  END IF;

  -- Always enforce initial status = 'new' and assigned_provider_id = NULL.
  -- The BEFORE INSERT trigger generates request_number and AFTER INSERT
  -- trigger writes the 'request_created' audit event atomically.
  INSERT INTO public.requests (
    name,
    phone,
    service_type,
    city_area,
    preferred_date,
    language,
    notes,
    status,
    assigned_provider_id
  )
  VALUES (
    v_name,
    v_phone,
    v_service_type,
    v_city_area,
    p_preferred_date,
    v_language,
    v_notes,
    'new'::public.request_status,
    NULL
  )
  RETURNING * INTO v_row;

  RETURN QUERY SELECT v_row.id, v_row.request_number, v_row.status, v_row.created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.create_service_request(text, text, text, text, date, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_service_request(text, text, text, text, date, text, text) TO anon, authenticated;

-- =============================================================================
-- Transactional RPC 2: Staff Status Transition
-- Enforces strict sequence: new -> contacted -> matched -> closed
-- Uses FOR UPDATE row locking to prevent concurrent transition bypasses.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.transition_request_status(
  p_request_id uuid,
  p_new_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_staff_id uuid;
  v_request public.requests%ROWTYPE;
  v_target_status public.request_status;
  v_is_valid boolean := false;
BEGIN
  v_staff_id := public.current_staff_id();
  IF v_staff_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED_STAFF' USING ERRCODE = '42501';
  END IF;

  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_REQUEST_ID' USING ERRCODE = '22023';
  END IF;

  IF p_new_status IS NULL OR p_new_status NOT IN ('new', 'contacted', 'matched', 'closed') THEN
    RAISE EXCEPTION 'INVALID_STATUS' USING ERRCODE = '22023';
  END IF;

  v_target_status := p_new_status::public.request_status;

  -- Lock row for the duration of the transaction to prevent concurrent races
  SELECT *
  INTO v_request
  FROM public.requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REQUEST_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_request.status = 'closed'::public.request_status THEN
    RAISE EXCEPTION 'REQUEST_CLOSED' USING ERRCODE = 'P0001';
  END IF;

  v_is_valid := (
    (v_request.status = 'new'::public.request_status AND v_target_status = 'contacted'::public.request_status)
    OR (v_request.status = 'contacted'::public.request_status AND v_target_status = 'matched'::public.request_status)
    OR (v_request.status = 'matched'::public.request_status AND v_target_status = 'closed'::public.request_status)
  );

  IF NOT v_is_valid THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION'
      USING ERRCODE = 'P0001',
            DETAIL = format('Cannot transition request from %s to %s', v_request.status, v_target_status);
  END IF;

  UPDATE public.requests
  SET status = v_target_status,
      updated_at = now()
  WHERE id = p_request_id
  RETURNING * INTO v_request;

  INSERT INTO public.status_events (
    request_id,
    event_type,
    old_status,
    new_status,
    provider_id,
    actor_id,
    metadata
  ) VALUES (
    v_request.id,
    'status_changed',
    CASE v_target_status
      WHEN 'contacted'::public.request_status THEN 'new'
      WHEN 'matched'::public.request_status THEN 'contacted'
      WHEN 'closed'::public.request_status THEN 'matched'
    END,
    v_target_status::text,
    v_request.assigned_provider_id,
    v_staff_id,
    jsonb_build_object('source', 'staff_console')
  );

  RETURN jsonb_build_object(
    'id', v_request.id,
    'request_number', v_request.request_number,
    'status', v_request.status,
    'assigned_provider_id', v_request.assigned_provider_id,
    'updated_at', v_request.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.transition_request_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_request_status(uuid, text) TO authenticated;

-- =============================================================================
-- Transactional RPC 3: Staff Provider Assignment
-- Preserves full assignment history and records an audit event atomically.
-- Rejects non-staff callers, closed requests, missing or inactive providers.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.assign_provider_to_request(
  p_request_id uuid,
  p_provider_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_staff_id uuid;
  v_request public.requests%ROWTYPE;
  v_provider public.providers%ROWTYPE;
  v_assignment public.assignments%ROWTYPE;
  v_previous_provider_id uuid;
BEGIN
  v_staff_id := public.current_staff_id();
  IF v_staff_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED_STAFF' USING ERRCODE = '42501';
  END IF;

  IF p_request_id IS NULL OR p_provider_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_ID' USING ERRCODE = '22023';
  END IF;

  -- Lock request row to prevent race conditions with concurrent status closing
  SELECT *
  INTO v_request
  FROM public.requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REQUEST_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_request.status = 'closed'::public.request_status THEN
    RAISE EXCEPTION 'REQUEST_CLOSED' USING ERRCODE = 'P0001';
  END IF;

  -- Lock provider row in share mode so deactivation cannot race mid-assignment
  SELECT *
  INTO v_provider
  FROM public.providers
  WHERE id = p_provider_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROVIDER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_provider.is_active THEN
    RAISE EXCEPTION 'PROVIDER_INACTIVE' USING ERRCODE = 'P0001';
  END IF;

  IF v_request.assigned_provider_id = p_provider_id THEN
    RAISE EXCEPTION 'PROVIDER_ALREADY_ASSIGNED' USING ERRCODE = 'P0001';
  END IF;

  v_previous_provider_id := v_request.assigned_provider_id;

  INSERT INTO public.assignments (
    request_id,
    provider_id,
    assigned_by
  ) VALUES (
    p_request_id,
    p_provider_id,
    v_staff_id
  )
  RETURNING * INTO v_assignment;

  UPDATE public.requests
  SET assigned_provider_id = p_provider_id,
      updated_at = now()
  WHERE id = p_request_id
  RETURNING * INTO v_request;

  INSERT INTO public.status_events (
    request_id,
    event_type,
    old_status,
    new_status,
    provider_id,
    actor_id,
    metadata
  ) VALUES (
    v_request.id,
    'provider_assigned',
    v_request.status::text,
    v_request.status::text,
    v_provider.id,
    v_staff_id,
    jsonb_build_object(
      'provider_name', v_provider.name,
      'previous_provider_id', v_previous_provider_id,
      'assignment_id', v_assignment.id
    )
  );

  RETURN jsonb_build_object(
    'assignment_id', v_assignment.id,
    'request_id', v_request.id,
    'provider_id', v_provider.id,
    'provider_name', v_provider.name,
    'assigned_by', v_staff_id,
    'assigned_at', v_assignment.assigned_at,
    'updated_at', v_request.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.assign_provider_to_request(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_provider_to_request(uuid, uuid) TO authenticated;

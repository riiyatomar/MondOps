-- =============================================================================
-- Migration 003: Role-Based Access Control (Admin / Staff) & Provider Management
-- MondOps — Mondovia Private Limited
--
-- SAFE & NON-DESTRUCTIVE:
--   - Preserves all existing tables, rows, requests, assignments & audit logs.
--   - Adds `role` column defaulting to 'staff' (NO existing staff auto-promoted).
--   - Adds `updated_at` column on `providers`.
--   - Enforces Admin-only provider creation, updates, and activate/deactivate
--     at BOTH the RLS policy level and inside SECURITY DEFINER RPC functions.
--   - Never physically deletes providers (preserves historical assignments).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Add role column to staff_members (default 'staff'; never auto-promotes)
-- -----------------------------------------------------------------------------
ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'staff';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'staff_members_role_check'
      AND conrelid = 'public.staff_members'::regclass
  ) THEN
    ALTER TABLE public.staff_members
      ADD CONSTRAINT staff_members_role_check
      CHECK (role IN ('staff', 'admin'));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_staff_members_user_active_role
  ON public.staff_members (user_id, is_active, role);

-- -----------------------------------------------------------------------------
-- 2. Add updated_at column + trigger + duplicate prevention index on providers
-- -----------------------------------------------------------------------------
ALTER TABLE public.providers
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_providers_set_updated_at ON public.providers;
CREATE TRIGGER trg_providers_set_updated_at
  BEFORE UPDATE ON public.providers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Prevent duplicate active/inactive providers with the same normalized phone
-- digits AND service_type (one phone may still offer a different service type).
CREATE UNIQUE INDEX IF NOT EXISTS idx_providers_unique_phone_service
  ON public.providers (regexp_replace(phone, '[^0-9]', '', 'g'), service_type);

-- -----------------------------------------------------------------------------
-- 3. Role authorization helper functions (non-recursive SECURITY DEFINER)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_staff_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT sm.role
  FROM public.staff_members sm
  WHERE sm.user_id = auth.uid()
    AND sm.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_staff()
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
      AND sm.role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.current_staff_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_staff_role() TO authenticated;

REVOKE ALL ON FUNCTION public.is_admin_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_staff() TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. RLS Policies & Privileges on providers
--    - Anonymous: NO access
--    - Active Staff ('staff'): SELECT only
--    - Active Admin ('admin'): SELECT, INSERT, UPDATE (never DELETE)
--    - Inactive / Non-staff authenticated: NO access
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON TABLE public.providers TO authenticated;
REVOKE DELETE ON TABLE public.providers FROM anon, authenticated;

DROP POLICY IF EXISTS "providers_staff_select" ON public.providers;
CREATE POLICY "providers_staff_select"
  ON public.providers
  FOR SELECT
  TO authenticated
  USING (public.is_active_staff());

DROP POLICY IF EXISTS "providers_admin_insert" ON public.providers;
CREATE POLICY "providers_admin_insert"
  ON public.providers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin_staff()
    AND char_length(btrim(name)) BETWEEN 2 AND 120
    AND char_length(btrim(phone)) BETWEEN 7 AND 20
    AND service_type IN (
      'Plumbing',
      'Electrical',
      'AC Repair',
      'Cleaning',
      'Carpentry',
      'Appliance Repair'
    )
    AND char_length(btrim(city_area)) BETWEEN 2 AND 120
    AND language IN ('English', 'Hindi', 'Both')
  );

DROP POLICY IF EXISTS "providers_admin_update" ON public.providers;
CREATE POLICY "providers_admin_update"
  ON public.providers
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_staff())
  WITH CHECK (
    public.is_admin_staff()
    AND char_length(btrim(name)) BETWEEN 2 AND 120
    AND char_length(btrim(phone)) BETWEEN 7 AND 20
    AND service_type IN (
      'Plumbing',
      'Electrical',
      'AC Repair',
      'Cleaning',
      'Carpentry',
      'Appliance Repair'
    )
    AND char_length(btrim(city_area)) BETWEEN 2 AND 120
    AND language IN ('English', 'Hindi', 'Both')
  );

-- -----------------------------------------------------------------------------
-- 5. Transactional Admin RPC: Create Provider
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_provider(
  p_name text,
  p_phone text,
  p_service_type text,
  p_city_area text,
  p_language text,
  p_is_active boolean DEFAULT true
)
RETURNS public.providers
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
  v_digits text := regexp_replace(v_phone, '[^0-9]', '', 'g');
  v_row public.providers%ROWTYPE;
BEGIN
  IF NOT public.is_admin_staff() THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF char_length(v_name) < 2 OR char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'INVALID_NAME' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_phone) < 7 OR char_length(v_phone) > 20 OR char_length(v_digits) < 7 OR char_length(v_digits) > 15 THEN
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

  IF v_language NOT IN ('English', 'Hindi', 'Both') THEN
    RAISE EXCEPTION 'INVALID_LANGUAGE' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.providers p
    WHERE regexp_replace(p.phone, '[^0-9]', '', 'g') = v_digits
      AND p.service_type = v_service_type
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_PROVIDER' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.providers (
    name,
    phone,
    service_type,
    city_area,
    language,
    is_active
  ) VALUES (
    v_name,
    v_phone,
    v_service_type,
    v_city_area,
    v_language,
    COALESCE(p_is_active, true)
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_provider(text, text, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_provider(text, text, text, text, text, boolean) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. Transactional Admin RPC: Update Provider Details
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_provider(
  p_provider_id uuid,
  p_name text,
  p_phone text,
  p_service_type text,
  p_city_area text,
  p_language text
)
RETURNS public.providers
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
  v_digits text := regexp_replace(v_phone, '[^0-9]', '', 'g');
  v_row public.providers%ROWTYPE;
BEGIN
  IF NOT public.is_admin_staff() THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_provider_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_ID' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_name) < 2 OR char_length(v_name) > 120 THEN
    RAISE EXCEPTION 'INVALID_NAME' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_phone) < 7 OR char_length(v_phone) > 20 OR char_length(v_digits) < 7 OR char_length(v_digits) > 15 THEN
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

  IF v_language NOT IN ('English', 'Hindi', 'Both') THEN
    RAISE EXCEPTION 'INVALID_LANGUAGE' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.providers WHERE id = p_provider_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROVIDER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.providers p
    WHERE p.id <> p_provider_id
      AND regexp_replace(p.phone, '[^0-9]', '', 'g') = v_digits
      AND p.service_type = v_service_type
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_PROVIDER' USING ERRCODE = '23505';
  END IF;

  UPDATE public.providers
  SET name = v_name,
      phone = v_phone,
      service_type = v_service_type,
      city_area = v_city_area,
      language = v_language,
      updated_at = now()
  WHERE id = p_provider_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_provider(uuid, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_provider(uuid, text, text, text, text, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 7. Transactional Admin RPC: Activate / Deactivate Provider (Soft Status Only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_provider_active(
  p_provider_id uuid,
  p_is_active boolean
)
RETURNS public.providers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.providers%ROWTYPE;
BEGIN
  IF NOT public.is_admin_staff() THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_provider_id IS NULL OR p_is_active IS NULL THEN
    RAISE EXCEPTION 'INVALID_INPUT' USING ERRCODE = '22023';
  END IF;

  UPDATE public.providers
  SET is_active = p_is_active,
      updated_at = now()
  WHERE id = p_provider_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PROVIDER_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_provider_active(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_provider_active(uuid, boolean) TO authenticated;

-- -----------------------------------------------------------------------------
-- 8. MANUAL INITIAL ADMIN DESIGNATION (run separately in Supabase SQL Editor)
--    Replace <ADMIN_EMAIL> with the email of an existing active staff user.
-- -----------------------------------------------------------------------------
-- UPDATE public.staff_members
-- SET role = 'admin'
-- WHERE email = '<ADMIN_EMAIL>'
--   AND is_active = true;

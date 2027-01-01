-- =============================================================================
-- Provider Management RBAC Verification Script
-- Runs inside BEGIN ... ROLLBACK so zero test records remain in production.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_admin_auth uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  v_staff_auth uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  v_created public.providers%ROWTYPE;
  v_req_id uuid;
  v_err text;
BEGIN
  INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  VALUES
    (v_admin_auth, 'authenticated', 'authenticated', 'verify-admin@mondovia.test', 'unused', now(), now(), now()),
    (v_staff_auth, 'authenticated', 'authenticated', 'verify-regstaff@mondovia.test', 'unused', now(), now(), now())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.staff_members (user_id, email, full_name, role, is_active)
  VALUES
    (v_admin_auth, 'verify-admin@mondovia.test', 'Verify Admin', 'admin', true),
    (v_staff_auth, 'verify-regstaff@mondovia.test', 'Verify Regular Staff', 'staff', true)
  ON CONFLICT (user_id) DO NOTHING;

  -- Create a throwaway test request (rolled back)
  SELECT r.id INTO v_req_id
  FROM public.create_service_request(
    'RBAC Provider Test',
    '+91 98450 77777',
    'Plumbing',
    'Indiranagar, Bengaluru',
    CURRENT_DATE + 2,
    'English',
    NULL
  ) r;

  -- 1. Regular staff CANNOT create provider via RPC or direct INSERT
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_staff_auth, 'role', 'authenticated')::text, true);

  BEGIN
    PERFORM public.admin_create_provider('Blocked Provider', '+91 99100 55501', 'Plumbing', 'Bengaluru', 'English', true);
    RAISE EXCEPTION 'FAIL: regular staff created provider via RPC';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: regular staff RPC create rejected';
  END;

  BEGIN
    INSERT INTO public.providers (name, phone, service_type, city_area, language)
    VALUES ('Blocked Direct', '+91 99100 55502', 'Plumbing', 'Bengaluru', 'English');
    RAISE EXCEPTION 'FAIL: regular staff inserted provider directly';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: regular staff direct INSERT rejected by RLS';
  END;

  -- 2. Admin CAN create, edit, deactivate, and reactivate provider
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_auth, 'role', 'authenticated')::text, true);

  SELECT * INTO v_created
  FROM public.admin_create_provider('Test Provider A', '+91 99100 55510', 'Plumbing', 'Indiranagar, Bengaluru', 'Both', true);
  RAISE NOTICE 'PASS: admin created provider %', v_created.id;

  -- Duplicate phone + service rejected
  BEGIN
    PERFORM public.admin_create_provider('Dup Provider', '+919910055510', 'Plumbing', 'Koramangala, Bengaluru', 'English', true);
    RAISE EXCEPTION 'FAIL: duplicate provider allowed';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS: duplicate provider rejected';
  END;

  -- Admin edits provider
  SELECT * INTO v_created
  FROM public.admin_update_provider(v_created.id, 'Test Provider A Updated', '+91 99100 55510', 'Plumbing', 'HSR Layout, Bengaluru', 'English');
  IF v_created.name <> 'Test Provider A Updated' THEN
    RAISE EXCEPTION 'FAIL: provider name did not update';
  END IF;
  RAISE NOTICE 'PASS: admin updated provider';

  -- Regular staff CANNOT edit or deactivate
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_staff_auth, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.admin_update_provider(v_created.id, 'Hacked Name', '+91 99100 55510', 'Plumbing', 'Bengaluru', 'English');
    RAISE EXCEPTION 'FAIL: regular staff edited provider';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: regular staff edit rejected';
  END;

  BEGIN
    PERFORM public.admin_set_provider_active(v_created.id, false);
    RAISE EXCEPTION 'FAIL: regular staff deactivated provider';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: regular staff deactivate rejected';
  END;

  -- Admin deactivates provider
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_auth, 'role', 'authenticated')::text, true);
  SELECT * INTO v_created FROM public.admin_set_provider_active(v_created.id, false);
  IF v_created.is_active THEN
    RAISE EXCEPTION 'FAIL: provider stayed active';
  END IF;
  RAISE NOTICE 'PASS: admin deactivated provider';

  -- Inactive provider cannot be assigned
  BEGIN
    PERFORM public.assign_provider_to_request(v_req_id, v_created.id);
    RAISE EXCEPTION 'FAIL: inactive provider assigned';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err NOT LIKE '%PROVIDER_INACTIVE%' THEN
      RAISE EXCEPTION 'FAIL: unexpected error %', v_err;
    END IF;
    RAISE NOTICE 'PASS: inactive provider assignment blocked';
  END;

  -- Admin reactivates provider -> regular staff CAN now assign
  SELECT * INTO v_created FROM public.admin_set_provider_active(v_created.id, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_staff_auth, 'role', 'authenticated')::text, true);
  PERFORM public.assign_provider_to_request(v_req_id, v_created.id);
  RAISE NOTICE 'PASS: reactivated provider assigned by regular staff';
END
$$;

ROLLBACK;

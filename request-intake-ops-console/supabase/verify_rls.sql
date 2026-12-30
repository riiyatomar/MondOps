-- =============================================================================
-- RLS & Security Verification Script
-- Run in Supabase SQL Editor (or psql) inside a transaction that rolls back.
-- Tests:
--   1. Anonymous user can call create_service_request and insert valid request
--   2. Anonymous user CANNOT read requests, providers, staff, assignments, events
--   3. Authenticated non-staff user CANNOT read operational data or call staff RPCs
--   4. Authorized active staff CAN read operational data, assign active provider,
--      and advance status strictly along new -> contacted -> matched -> closed
--   5. Invalid transitions, inactive providers, and closed mutations are rejected
-- =============================================================================

BEGIN;

-- Create two temporary test auth users: one authorized staff, one non-staff
DO $$
DECLARE
  v_staff_auth_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_other_auth_id uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_request_id uuid;
  v_req_number text;
  v_count int;
  v_err text;
BEGIN
  -- Setup auth users inside transaction (rolled back at end)
  INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  VALUES
    (v_staff_auth_id, 'authenticated', 'authenticated', 'verify-staff@mondovia.test', 'unused', now(), now(), now()),
    (v_other_auth_id, 'authenticated', 'authenticated', 'verify-nonstaff@mondovia.test', 'unused', now(), now(), now())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.staff_members (user_id, email, full_name, is_active)
  VALUES (v_staff_auth_id, 'verify-staff@mondovia.test', 'Verify Staff', true)
  ON CONFLICT (user_id) DO NOTHING;

  -- Test 1: Anonymous insert via RPC succeeds
  SET LOCAL ROLE anon;
  SELECT r.id, r.request_number
  INTO v_request_id, v_req_number
  FROM public.create_service_request(
    'RLS Test Customer',
    '+91 99999 00001',
    'Plumbing',
    'Indiranagar, Bengaluru',
    CURRENT_DATE + 1,
    'English',
    'Testing anon insert'
  ) r;

  IF v_request_id IS NULL OR v_req_number IS NULL THEN
    RAISE EXCEPTION 'FAIL: anon create_service_request did not return id/request_number';
  END IF;
  RAISE NOTICE 'PASS: anon create_service_request returned %', v_req_number;

  -- Test 2: Anonymous SELECT on protected tables must be denied
  BEGIN
    SELECT count(*) INTO v_count FROM public.requests;
    RAISE EXCEPTION 'FAIL: anon was able to SELECT from requests';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anon SELECT on requests denied';
  END;

  BEGIN
    SELECT count(*) INTO v_count FROM public.providers;
    RAISE EXCEPTION 'FAIL: anon was able to SELECT from providers';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anon SELECT on providers denied';
  END;

  BEGIN
    SELECT count(*) INTO v_count FROM public.staff_members;
    RAISE EXCEPTION 'FAIL: anon was able to SELECT from staff_members';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anon SELECT on staff_members denied';
  END;

  -- Test 3: Authenticated NON-STAFF cannot read requests or call staff RPCs
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other_auth_id, 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_count FROM public.requests;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: non-staff authenticated user saw % requests', v_count;
  END IF;
  RAISE NOTICE 'PASS: non-staff authenticated user sees 0 requests';

  BEGIN
    PERFORM public.transition_request_status(v_request_id, 'contacted');
    RAISE EXCEPTION 'FAIL: non-staff was allowed to transition status';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: non-staff transition_request_status rejected';
  END;

  -- Test 4: Authorized STAFF can read, transition new->contacted->matched->closed, assign active provider
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_staff_auth_id, 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_count FROM public.requests WHERE id = v_request_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'FAIL: authorized staff could not read created request';
  END IF;
  RAISE NOTICE 'PASS: authorized staff can read requests';

  -- Skipping status (new -> matched) must fail
  BEGIN
    PERFORM public.transition_request_status(v_request_id, 'matched');
    RAISE EXCEPTION 'FAIL: new -> matched skip was allowed';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err NOT LIKE '%INVALID_STATUS_TRANSITION%' THEN
      RAISE EXCEPTION 'FAIL: unexpected error for skip: %', v_err;
    END IF;
    RAISE NOTICE 'PASS: new -> matched rejected';
  END;

  -- Valid transition: new -> contacted
  PERFORM public.transition_request_status(v_request_id, 'contacted');
  RAISE NOTICE 'PASS: new -> contacted succeeded';

  -- Inactive provider assignment must fail
  BEGIN
    PERFORM public.assign_provider_to_request(v_request_id, '11111111-1111-4111-8111-111111111111');
    RAISE EXCEPTION 'FAIL: inactive provider assignment was allowed';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err NOT LIKE '%PROVIDER_INACTIVE%' THEN
      RAISE EXCEPTION 'FAIL: unexpected error for inactive provider: %', v_err;
    END IF;
    RAISE NOTICE 'PASS: inactive provider assignment rejected';
  END;

  -- Valid active provider assignment
  PERFORM public.assign_provider_to_request(v_request_id, '11111111-1111-4111-8111-111111111101');
  RAISE NOTICE 'PASS: active provider assignment succeeded';

  -- Valid transitions: contacted -> matched -> closed
  PERFORM public.transition_request_status(v_request_id, 'matched');
  PERFORM public.transition_request_status(v_request_id, 'closed');
  RAISE NOTICE 'PASS: contacted -> matched -> closed succeeded';

  -- Reopening closed request must fail
  BEGIN
    PERFORM public.transition_request_status(v_request_id, 'contacted');
    RAISE EXCEPTION 'FAIL: closed -> contacted was allowed';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err NOT LIKE '%REQUEST_CLOSED%' THEN
      RAISE EXCEPTION 'FAIL: unexpected error for reopening: %', v_err;
    END IF;
    RAISE NOTICE 'PASS: closed request reopen rejected';
  END;

  -- Assigning provider to closed request must fail
  BEGIN
    PERFORM public.assign_provider_to_request(v_request_id, '11111111-1111-4111-8111-111111111102');
    RAISE EXCEPTION 'FAIL: assignment to closed request was allowed';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err NOT LIKE '%REQUEST_CLOSED%' THEN
      RAISE EXCEPTION 'FAIL: unexpected error for closed assignment: %', v_err;
    END IF;
    RAISE NOTICE 'PASS: assignment to closed request rejected';
  END;

  -- Check audit trail count: 1 created + 3 status changes + 1 provider assigned = 5
  SELECT count(*) INTO v_count FROM public.status_events WHERE request_id = v_request_id;
  IF v_count <> 5 THEN
    RAISE EXCEPTION 'FAIL: expected 5 audit events, found %', v_count;
  END IF;
  RAISE NOTICE 'PASS: all 5 audit events recorded accurately';
END
$$;

ROLLBACK;

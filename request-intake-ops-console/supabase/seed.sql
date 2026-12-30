-- =============================================================================
-- Idempotent Seed Data for Request Intake & Ops Console
-- Safe to run multiple times without creating duplicate demo records.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Seed Providers (fixed UUIDs + ON CONFLICT DO NOTHING for idempotency)
-- Includes active and inactive providers to demonstrate assignment validation.
-- -----------------------------------------------------------------------------
INSERT INTO public.providers (id, name, phone, service_type, city_area, language, is_active)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'Rajesh Sharma',      '+91 98101 22301', 'Plumbing',         'Indiranagar, Bengaluru', 'Both',    true),
  ('11111111-1111-4111-8111-111111111102', 'Amit Verma',         '+91 98101 22302', 'Plumbing',         'Koramangala, Bengaluru', 'Hindi',   true),
  ('11111111-1111-4111-8111-111111111103', 'Vikram Nair',        '+91 98101 22303', 'Electrical',       'Whitefield, Bengaluru',  'English', true),
  ('11111111-1111-4111-8111-111111111104', 'Suresh Yadav',       '+91 98101 22304', 'Electrical',       'Indiranagar, Bengaluru', 'Hindi',   true),
  ('11111111-1111-4111-8111-111111111105', 'Kiran Patil',        '+91 98101 22305', 'AC Repair',        'HSR Layout, Bengaluru',  'Both',    true),
  ('11111111-1111-4111-8111-111111111106', 'Deepak Singh',       '+91 98101 22306', 'AC Repair',        'Koramangala, Bengaluru', 'Hindi',   true),
  ('11111111-1111-4111-8111-111111111107', 'Sunita Devi',        '+91 98101 22307', 'Cleaning',         'Jayanagar, Bengaluru',   'Hindi',   true),
  ('11111111-1111-4111-8111-111111111108', 'Meera Krishnan',     '+91 98101 22308', 'Cleaning',         'Indiranagar, Bengaluru', 'English', true),
  ('11111111-1111-4111-8111-111111111109', 'Manoj Vishwakarma',  '+91 98101 22309', 'Carpentry',        'Whitefield, Bengaluru',  'Both',    true),
  ('11111111-1111-4111-8111-111111111110', 'Rohan Deshmukh',     '+91 98101 22310', 'Appliance Repair', 'HSR Layout, Bengaluru',  'English', true),
  ('11111111-1111-4111-8111-111111111111', 'Anil Kulkarni',      '+91 98101 22311', 'Plumbing',         'Jayanagar, Bengaluru',   'Both',    false),
  ('11111111-1111-4111-8111-111111111112', 'Farhan Qureshi',     '+91 98101 22312', 'Electrical',       'HSR Layout, Bengaluru',  'Hindi',   false)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Seed Requests (fixed UUIDs + unique request_numbers for idempotency)
-- Demonstrates all lifecycle statuses: new, contacted, matched, closed.
-- -----------------------------------------------------------------------------
INSERT INTO public.requests (
  id,
  request_number,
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
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    'REQ-2026-9001',
    'Aarav Mehta',
    '+91 98450 11001',
    'Plumbing',
    'Indiranagar, Bengaluru',
    CURRENT_DATE + 1,
    'English',
    'Kitchen sink pipe leaking under the cabinet since morning.',
    'new',
    NULL
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    'REQ-2026-9002',
    'Priya Gupta',
    '+91 98450 11002',
    'Electrical',
    'Koramangala, Bengaluru',
    CURRENT_DATE + 2,
    'Hindi',
    'Living room MCB trips whenever the geyser is turned on.',
    'new',
    NULL
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    'REQ-2026-9003',
    'Neha Joshi',
    '+91 98450 11003',
    'AC Repair',
    'HSR Layout, Bengaluru',
    CURRENT_DATE + 1,
    'English',
    'Split AC blowing warm air, needs gas check and servicing.',
    'contacted',
    NULL
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    'REQ-2026-9004',
    'Ramesh Iyer',
    '+91 98450 11004',
    'Cleaning',
    'Jayanagar, Bengaluru',
    CURRENT_DATE + 3,
    'Hindi',
    'Deep cleaning for a 2BHK apartment before guests arrive.',
    'contacted',
    NULL
  ),
  (
    '22222222-2222-4222-8222-222222222205',
    'REQ-2026-9005',
    'Kavita Rao',
    '+91 98450 11005',
    'Plumbing',
    'Indiranagar, Bengaluru',
    CURRENT_DATE + 1,
    'English',
    'Bathroom shower diverter replacement.',
    'matched',
    '11111111-1111-4111-8111-111111111101'
  ),
  (
    '22222222-2222-4222-8222-222222222206',
    'REQ-2026-9006',
    'Siddharth Kapoor',
    '+91 98450 11006',
    'AC Repair',
    'Koramangala, Bengaluru',
    CURRENT_DATE + 2,
    'Hindi',
    'Annual maintenance for two window AC units.',
    'matched',
    '11111111-1111-4111-8111-111111111106'
  ),
  (
    '22222222-2222-4222-8222-222222222207',
    'REQ-2026-9007',
    'Ananya Menon',
    '+91 98450 11007',
    'Carpentry',
    'Whitefield, Bengaluru',
    CURRENT_DATE - 1,
    'English',
    'Wardrobe hinge repair completed smoothly.',
    'closed',
    '11111111-1111-4111-8111-111111111109'
  ),
  (
    '22222222-2222-4222-8222-222222222208',
    'REQ-2026-9008',
    'Vivek Tiwari',
    '+91 98450 11008',
    'Appliance Repair',
    'HSR Layout, Bengaluru',
    CURRENT_DATE - 2,
    'English',
    'Front-load washing machine drain pump issue.',
    'closed',
    '11111111-1111-4111-8111-111111111110'
  ),
  (
    '22222222-2222-4222-8222-222222222209',
    'REQ-2026-9009',
    'Pooja Sharma',
    '+91 98450 11009',
    'Electrical',
    'Whitefield, Bengaluru',
    CURRENT_DATE + 4,
    'English',
    'Need two ceiling fans installed in bedroom and study.',
    'new',
    NULL
  ),
  (
    '22222222-2222-4222-8222-222222222210',
    'REQ-2026-9010',
    'Sanjay Agarwal',
    '+91 98450 11010',
    'Cleaning',
    'Indiranagar, Bengaluru',
    CURRENT_DATE + 2,
    'English',
    'Sofa shampooing and balcony pressure wash.',
    'contacted',
    NULL
  )
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Staff Provisioning Example (run manually AFTER creating the auth user in
--    Supabase Dashboard -> Authentication -> Users -> Add user)
-- -----------------------------------------------------------------------------
-- INSERT INTO public.staff_members (user_id, email, full_name, is_active)
-- VALUES (
--   '<AUTH_USER_UUID>',
--   'ops.admin@mondovia.example',
--   'Operations Admin',
--   true
-- )
-- ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Keep sequence ahead of any demo numbers
-- -----------------------------------------------------------------------------
SELECT setval(
  'public.request_number_seq',
  GREATEST(
    (SELECT COALESCE(last_value, 1) FROM public.request_number_seq),
    100
  ),
  true
);

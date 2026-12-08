-- =============================================================================
-- QuickBite S6 — ADCET Chougule's Cafe Activation Template (NO FAKE DATA)
-- Fill the placeholders inside angle brackets (<...>) with verified business data
-- supplied by the ADCET pilot canteen owner before running in Supabase SQL Editor.
-- =============================================================================

-- 1. Update ADCET college city/metadata if needed
UPDATE public.colleges
SET
  name = 'ADCET', -- or full official college name if desired
  short_label = 'ADCET',
  city = '<VERIFIED_CITY>',
  state = 'Maharashtra',
  is_active = true
WHERE id = '11111111-1111-4111-8111-111111111104';

-- 2. Populate verified profile details and activate ONLY ADCET Chougule's Cafe
UPDATE public.canteens
SET
  description = '<VERIFIED_DESCRIPTION>',
  location_label = '<VERIFIED_CAMPUS_LOCATION>',
  tagline = '<VERIFIED_SHORT_TAGLINE>',
  operating_hours = '<VERIFIED_OPERATING_HOURS>',
  estimated_pickup_minutes = 12,
  closed_notice = NULL,
  is_active = true,
  is_open = true,
  is_pilot = true,
  online_payments_enabled = true,
  counter_payments_enabled = false
WHERE id = '22222222-2222-4222-8222-222222222205';

-- 3. Assign real canteen staff / owner account(s) (must already have registered in auth.users/profiles)
-- INSERT INTO public.canteen_staff (canteen_id, user_id, staff_role, is_active)
-- SELECT '22222222-2222-4222-8222-222222222205', p.id, 'canteen_owner', true
-- FROM public.profiles p
-- WHERE p.email = '<VERIFIED_STAFF_EMAIL>'
-- ON CONFLICT (canteen_id, user_id) DO UPDATE SET is_active = true, staff_role = 'canteen_owner';
--
-- UPDATE public.profiles
-- SET role = 'canteen_owner'
-- WHERE email = '<VERIFIED_STAFF_EMAIL>';

-- 4. Insert verified menu categories & menu items (integer paise: e.g., Rs 20 = 2000)
-- Example:
-- INSERT INTO public.menu_categories (canteen_id, name, sort_order, is_active)
-- VALUES ('22222222-2222-4222-8222-222222222205', '<CATEGORY_NAME>', 1, true);

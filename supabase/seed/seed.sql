-- =============================================================================
-- QuickBite Development / Initial Pilot Seed Data (Idempotent)
-- Note: Pilot canteens can be onboarded directly in SQL/Dashboard without source changes.
-- =============================================================================

INSERT INTO public.colleges (id, name, short_label, slug, city, state, is_active)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'COEP Tech — North Campus',
    'North Campus',
    'coep-north-campus',
    'Pune',
    'Maharashtra',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'PICT — Main Academic Block',
    'Main Block',
    'pict-main-block',
    'Pune',
    'Maharashtra',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'MIT-WPU — Kothrud Campus (Onboarding)',
    'Kothrud Campus',
    'mit-wpu-kothrud',
    'Pune',
    'Maharashtra',
    false
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.canteens (
  id,
  college_id,
  name,
  description,
  location_label,
  tagline,
  estimated_pickup_minutes,
  operating_hours,
  closed_notice,
  is_active,
  is_open,
  token_prefix
)
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111101',
    'Canteen Corner',
    'Fast campus snacks, hot breakfast plates, and chai near the North Gate.',
    'North Gate Courtyard • Ground Floor',
    'Quick snacks & hot plates',
    12,
    '8:30 AM – 6:30 PM',
    NULL,
    true,
    true,
    'C'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111101',
    'Chai & Chaat Hub',
    'Crispy samosas, grilled sandwiches, and cutting chai between lectures.',
    'Library Annex • Stall 2',
    'Chai, samosas & toasties',
    8,
    NULL,
    NULL,
    true,
    true,
    'H'
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    '11111111-1111-4111-8111-111111111101',
    'Mechanical Wing Tuck Shop',
    'Afternoon snacks, bun maska, and filter coffee beside the Mechanical Wing.',
    'Mechanical Block • East Arcade',
    'Bakery snacks & coffee',
    10,
    '9:00 AM – 5:00 PM',
    'Currently closed — counter reopens on next scheduled campus session.',
    true,
    false,
    'M'
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111102',
    'Quad Café & Meals',
    'Freshly prepared dosas, mini thalis, and cold coffee for short breaks.',
    'Central Quad • Wing B',
    'South Indian & lunch bowls',
    15,
    '8:00 AM – 7:00 PM',
    NULL,
    true,
    true,
    'Q'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.menu_categories (canteen_id, name, sort_order, is_active)
VALUES
  ('22222222-2222-4222-8222-222222222201', 'Snacks', 1, true),
  ('22222222-2222-4222-8222-222222222201', 'Breakfast', 2, true),
  ('22222222-2222-4222-8222-222222222201', 'Meals', 3, true),
  ('22222222-2222-4222-8222-222222222201', 'Beverages', 4, true),
  ('22222222-2222-4222-8222-222222222201', 'Desserts', 5, true),
  ('22222222-2222-4222-8222-222222222202', 'Snacks', 1, true),
  ('22222222-2222-4222-8222-222222222202', 'Beverages', 2, true),
  ('22222222-2222-4222-8222-222222222204', 'Snacks', 1, true),
  ('22222222-2222-4222-8222-222222222204', 'Beverages', 2, true),
  ('22222222-2222-4222-8222-222222222203', 'Breakfast', 1, true),
  ('22222222-2222-4222-8222-222222222203', 'Meals', 2, true),
  ('22222222-2222-4222-8222-222222222203', 'Beverages', 3, true)
ON CONFLICT (canteen_id, name) DO NOTHING;

INSERT INTO public.menu_items (
  id,
  canteen_id,
  category_id,
  category,
  name,
  description,
  price_paise,
  is_available,
  is_active,
  unavailable_reason,
  prep_time_minutes,
  is_veg,
  is_popular,
  visual_variant
)
SELECT
  v.id::uuid,
  v.canteen_id::uuid,
  mc.id,
  v.category,
  v.name,
  v.description,
  v.price_paise,
  v.is_available,
  true,
  v.unavailable_reason,
  v.prep_time_minutes,
  v.is_veg,
  v.is_popular,
  v.visual_variant
FROM (
  VALUES
    ('33333333-3333-4333-8333-333333333301', '22222222-2222-4222-8222-222222222201', 'Snacks', 'Vada Pav', 'Mumbai''s classic potato vada in a soft bun, with garlic & green chutney.', 2500, true, NULL, 5, true, true, 'vada-pav'),
    ('33333333-3333-4333-8333-333333333302', '22222222-2222-4222-8222-222222222201', 'Breakfast', 'Poha', 'Light, flavourful flattened rice with roasted peanuts, sev, and lemon.', 4000, true, NULL, 6, true, true, 'poha'),
    ('33333333-3333-4333-8333-333333333303', '22222222-2222-4222-8222-222222222201', 'Meals', 'Masala Dosa', 'Crisp dosa filled with spiced potato masala, served with chutney and sambar.', 7000, true, NULL, 10, true, true, 'masala-dosa'),
    ('33333333-3333-4333-8333-333333333304', '22222222-2222-4222-8222-222222222201', 'Snacks', 'Samosa Plate', 'Two crisp golden samosas served with tamarind and mint chutney.', 3000, true, NULL, 5, true, false, 'samosa'),
    ('33333333-3333-4333-8333-333333333313', '22222222-2222-4222-8222-222222222201', 'Breakfast', 'Bombay Grilled Sandwich', 'Toasted 3-layer vegetable sandwich with green mint chutney.', 5500, true, NULL, 7, true, false, 'sandwich'),
    ('33333333-3333-4333-8333-333333333305', '22222222-2222-4222-8222-222222222201', 'Meals', 'Mini Veg Thali', 'Two chapatis, seasonal sabzi, dal, steamed rice, and fresh salad.', 9500, true, NULL, 12, true, false, 'thali'),
    ('33333333-3333-4333-8333-333333333306', '22222222-2222-4222-8222-222222222201', 'Beverages', 'Cutting Chai', 'Freshly brewed ginger-cardamom campus chai.', 1500, true, NULL, 3, true, false, 'chai'),
    ('33333333-3333-4333-8333-333333333307', '22222222-2222-4222-8222-222222222201', 'Beverages', 'Cold Coffee', 'Chilled blended coffee topped with light cocoa dust.', 4500, true, NULL, 4, true, false, 'coffee'),
    ('33333333-3333-4333-8333-333333333314', '22222222-2222-4222-8222-222222222201', 'Desserts', 'Gulab Jamun (2 pcs)', 'Warm cardamom-scented khoya dumplings in rose sugar syrup.', 3500, true, NULL, 3, true, false, 'dessert-placeholder'),
    ('33333333-3333-4333-8333-333333333315', '22222222-2222-4222-8222-222222222201', 'Snacks', 'Kanda Bhaji Plate', 'Crispy onion fritters served hot with green chutney.', 3500, false, 'Sold out at counter', 8, true, false, 'samosa'),
    ('33333333-3333-4333-8333-333333333308', '22222222-2222-4222-8222-222222222202', 'Snacks', 'Bombay Grilled Sandwich', 'Toasted 3-layer vegetable sandwich with green mint chutney.', 5500, true, NULL, 7, true, true, 'sandwich'),
    ('33333333-3333-4333-8333-333333333309', '22222222-2222-4222-8222-222222222202', 'Beverages', 'Masala Chai', 'Steaming spiced tea brewed fresh for short lecture breaks.', 2000, true, NULL, 3, true, false, 'chai'),
    ('33333333-3333-4333-8333-333333333316', '22222222-2222-4222-8222-222222222204', 'Snacks', 'Veg Puff & Chai Combo', 'Flaky spiced veg puff paired with hot ginger tea.', 3500, true, NULL, 5, true, true, 'samosa'),
    ('33333333-3333-4333-8333-333333333317', '22222222-2222-4222-8222-222222222204', 'Beverages', 'Campus Cold Brew', 'Chilled black coffee lightly sweetened over ice.', 4500, true, NULL, 4, true, false, 'coffee'),
    ('33333333-3333-4333-8333-333333333310', '22222222-2222-4222-8222-222222222203', 'Meals', 'Masala Dosa', 'Golden crisp dosa with spiced potato filling and coconut chutney.', 7000, true, NULL, 10, true, true, 'masala-dosa'),
    ('33333333-3333-4333-8333-333333333311', '22222222-2222-4222-8222-222222222203', 'Breakfast', 'Kanda Poha', 'Warm flattened rice tossed with onions, curry leaves, and sev.', 3500, true, NULL, 6, true, true, 'poha'),
    ('33333333-3333-4333-8333-333333333312', '22222222-2222-4222-8222-222222222203', 'Beverages', 'Iced Filter Coffee', 'South Indian decoction poured over chilled milk and ice.', 4000, true, NULL, 4, true, false, 'coffee')
) AS v(
  id,
  canteen_id,
  category,
  name,
  description,
  price_paise,
  is_available,
  unavailable_reason,
  prep_time_minutes,
  is_veg,
  is_popular,
  visual_variant
)
JOIN public.menu_categories mc
  ON mc.canteen_id = v.canteen_id::uuid
 AND mc.name = v.category
ON CONFLICT (id) DO NOTHING;

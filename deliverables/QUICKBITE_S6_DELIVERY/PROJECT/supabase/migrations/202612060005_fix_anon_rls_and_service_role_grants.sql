-- =============================================================================
-- QuickBite Migration 0005: Fix service_role Table Grants & Anon Catalog RLS
-- =============================================================================

-- 1. Grant full privileges in public schema to service_role (needed by Edge Functions)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- 2. Split catalog SELECT policies cleanly between anon and authenticated
--    so anon never evaluates is_canteen_staff_for() / is_platform_admin()
DROP POLICY IF EXISTS "canteens_read_active_or_assigned_staff" ON public.canteens;
CREATE POLICY "canteens_anon_read_active"
  ON public.canteens FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY "canteens_authenticated_read"
  ON public.canteens FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR public.is_canteen_staff_for(id)
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS "menu_categories_read" ON public.menu_categories;
CREATE POLICY "menu_categories_anon_read_active"
  ON public.menu_categories FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY "menu_categories_authenticated_read"
  ON public.menu_categories FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR public.is_canteen_staff_for(canteen_id)
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS "menu_items_read" ON public.menu_items;
CREATE POLICY "menu_items_anon_read_active"
  ON public.menu_items FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY "menu_items_authenticated_read"
  ON public.menu_items FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR public.is_canteen_staff_for(canteen_id)
    OR public.is_platform_admin()
  );

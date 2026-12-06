-- =============================================================================
-- QuickBite Migration 0004: Advisor Security Hardening & FK Covering Indexes
-- =============================================================================

-- 1. Create private schema for internal trigger/RLS helpers (not exposed via Data API)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO postgres, service_role;

-- 2. Revoke public/API execution on trigger functions & internal helpers
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_profile_security_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_notification_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_pickup_token(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.insert_order_notification_if_enabled(uuid, uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;

-- 3. Add covering indexes for foreign keys flagged by Performance Advisor
CREATE INDEX IF NOT EXISTS idx_canteen_staff_assigned_by
  ON public.canteen_staff (assigned_by)
  WHERE assigned_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_menu_items_category_id
  ON public.menu_items (category_id)
  WHERE category_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_related_order_id
  ON public.notifications (related_order_id)
  WHERE related_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_order_items_menu_item_id
  ON public.order_items (menu_item_id)
  WHERE menu_item_id IS NOT NULL;

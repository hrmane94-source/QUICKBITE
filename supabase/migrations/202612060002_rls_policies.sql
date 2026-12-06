-- =============================================================================
-- QuickBite Migration 0002: Authorization Helpers & Row Level Security (RLS)
-- =============================================================================

-- Authorization helpers (SECURITY DEFINER reading trusted tables only — never user_metadata)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_deleted = false
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'platform_admin'
      AND p.is_deleted = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_canteen_staff_for(p_canteen_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.canteen_staff cs
    JOIN public.profiles p ON p.id = cs.user_id
    WHERE cs.canteen_id = p_canteen_id
      AND cs.user_id = auth.uid()
      AND cs.is_active = true
      AND p.is_deleted = false
      AND p.role IN ('canteen_owner', 'canteen_staff', 'platform_admin')
  );
$$;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_canteen_staff_for(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_canteen_staff_for(uuid) TO authenticated;

-- Explicit table grants (RLS governs row access)
GRANT SELECT ON public.colleges, public.canteens, public.menu_categories, public.menu_items TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles, public.notification_preferences, public.device_push_tokens TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT SELECT ON public.canteen_staff, public.orders, public.order_items TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.menu_categories, public.menu_items TO authenticated;
GRANT UPDATE ON public.canteens TO authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;

-- Enable RLS on every table in public
ALTER TABLE public.colleges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canteens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canteen_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. Colleges
CREATE POLICY "colleges_public_read"
  ON public.colleges FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "colleges_admin_insert"
  ON public.colleges FOR INSERT
  TO authenticated
  WITH CHECK (public.is_platform_admin());

CREATE POLICY "colleges_admin_update"
  ON public.colleges FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

CREATE POLICY "colleges_admin_delete"
  ON public.colleges FOR DELETE
  TO authenticated
  USING (public.is_platform_admin());

-- 2. Profiles (strict owner-only + platform_admin; role escalation prevented by trigger & WITH CHECK)
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id OR public.is_platform_admin());

CREATE POLICY "profiles_insert_own_student_only"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) = id
    AND role = 'student'
    AND is_deleted = false
    AND verification_status = 'not_started'
  );

CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id OR public.is_platform_admin())
  WITH CHECK (
    public.is_platform_admin()
    OR (
      (select auth.uid()) = id
      AND role = public.current_user_role()
      AND is_deleted = false
    )
  );

-- 3. Canteens
CREATE POLICY "canteens_read_active_or_assigned_staff"
  ON public.canteens FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR public.is_canteen_staff_for(id)
    OR public.is_platform_admin()
  );

CREATE POLICY "canteens_staff_update_assigned"
  ON public.canteens FOR UPDATE
  TO authenticated
  USING (public.is_canteen_staff_for(id) OR public.is_platform_admin())
  WITH CHECK (public.is_canteen_staff_for(id) OR public.is_platform_admin());

-- 4. Canteen Staff assignments
CREATE POLICY "canteen_staff_select_own_or_admin"
  ON public.canteen_staff FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id OR public.is_platform_admin());

CREATE POLICY "canteen_staff_admin_insert"
  ON public.canteen_staff FOR INSERT
  TO authenticated
  WITH CHECK (public.is_platform_admin());

CREATE POLICY "canteen_staff_admin_update"
  ON public.canteen_staff FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

CREATE POLICY "canteen_staff_admin_delete"
  ON public.canteen_staff FOR DELETE
  TO authenticated
  USING (public.is_platform_admin());

-- 5. Menu Categories
CREATE POLICY "menu_categories_read"
  ON public.menu_categories FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR public.is_canteen_staff_for(canteen_id)
    OR public.is_platform_admin()
  );

CREATE POLICY "menu_categories_staff_insert"
  ON public.menu_categories FOR INSERT
  TO authenticated
  WITH CHECK (public.is_canteen_staff_for(canteen_id) OR public.is_platform_admin());

CREATE POLICY "menu_categories_staff_update"
  ON public.menu_categories FOR UPDATE
  TO authenticated
  USING (public.is_canteen_staff_for(canteen_id) OR public.is_platform_admin())
  WITH CHECK (public.is_canteen_staff_for(canteen_id) OR public.is_platform_admin());

CREATE POLICY "menu_categories_staff_delete"
  ON public.menu_categories FOR DELETE
  TO authenticated
  USING (public.is_canteen_staff_for(canteen_id) OR public.is_platform_admin());

-- 6. Menu Items
CREATE POLICY "menu_items_read"
  ON public.menu_items FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    OR public.is_canteen_staff_for(canteen_id)
    OR public.is_platform_admin()
  );

CREATE POLICY "menu_items_staff_insert"
  ON public.menu_items FOR INSERT
  TO authenticated
  WITH CHECK (public.is_canteen_staff_for(canteen_id) OR public.is_platform_admin());

CREATE POLICY "menu_items_staff_update"
  ON public.menu_items FOR UPDATE
  TO authenticated
  USING (public.is_canteen_staff_for(canteen_id) OR public.is_platform_admin())
  WITH CHECK (public.is_canteen_staff_for(canteen_id) OR public.is_platform_admin());

CREATE POLICY "menu_items_staff_delete"
  ON public.menu_items FOR DELETE
  TO authenticated
  USING (public.is_canteen_staff_for(canteen_id) OR public.is_platform_admin());

-- 7. Orders (direct SELECT only; all writes MUST go through place_order / transition_order_status RPCs)
CREATE POLICY "orders_select_student_staff_or_admin"
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = student_id
    OR public.is_canteen_staff_for(canteen_id)
    OR public.is_platform_admin()
  );

-- 8. Order Items (read matches parent order access; writes via RPC only)
CREATE POLICY "order_items_select_via_order"
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = order_id
        AND (
          o.student_id = (select auth.uid())
          OR public.is_canteen_staff_for(o.canteen_id)
          OR public.is_platform_admin()
        )
    )
  );

-- 9. Notifications (owner SELECT / mark-read UPDATE / DELETE; inserts created by RPCs/admin only)
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id OR public.is_platform_admin());

CREATE POLICY "notifications_update_own_read_state"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "notifications_delete_own"
  ON public.notifications FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 10. Notification Preferences
CREATE POLICY "notification_preferences_own_all"
  ON public.notification_preferences FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 10b. Device Push Tokens
CREATE POLICY "device_push_tokens_own_all"
  ON public.device_push_tokens FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 11. Audit Logs (platform_admin read only; writes via trusted SECURITY DEFINER RPCs/functions)
CREATE POLICY "audit_logs_admin_read"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());

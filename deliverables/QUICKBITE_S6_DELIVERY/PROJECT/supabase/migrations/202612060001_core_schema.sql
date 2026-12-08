-- =============================================================================
-- QuickBite Migration 0001: Core Schema, Constraints, Indexes & Triggers
-- =============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Colleges
CREATE TABLE IF NOT EXISTS public.colleges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 200),
  short_label text NOT NULL CHECK (char_length(btrim(short_label)) BETWEEN 2 AND 80),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  city text NOT NULL CHECK (char_length(btrim(city)) BETWEEN 2 AND 100),
  state text NOT NULL DEFAULT 'Maharashtra' CHECK (char_length(btrim(state)) BETWEEN 2 AND 100),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_colleges_updated_at
  BEFORE UPDATE ON public.colleges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'student' CHECK (
    role IN ('student', 'canteen_owner', 'canteen_staff', 'platform_admin')
  ),
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 100),
  email text,
  phone_number text CHECK (phone_number IS NULL OR phone_number ~ '^[6-9][0-9]{9}$'),
  selected_college_id uuid REFERENCES public.colleges(id) ON DELETE SET NULL,
  avatar_color_id text NOT NULL DEFAULT 'mint' CHECK (
    avatar_color_id IN ('mint', 'ivory', 'teal', 'coral')
  ),
  verification_status text NOT NULL DEFAULT 'not_started' CHECK (
    verification_status IN ('not_started', 'pending', 'verified', 'rejected', 'manual_review')
  ),
  is_deleted boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_selected_college
  ON public.profiles (selected_college_id)
  WHERE selected_college_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_role
  ON public.profiles (role);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent privilege/status column escalation by ordinary authenticated clients
CREATE OR REPLACE FUNCTION public.protect_profile_security_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF v_role IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Cannot change profile id';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Unauthorized profile role modification';
    END IF;
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      RAISE EXCEPTION 'Unauthorized verification status modification';
    END IF;
    IF NEW.is_deleted IS DISTINCT FROM OLD.is_deleted OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
      RAISE EXCEPTION 'Use trusted account deletion workflow';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_protect_security
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_security_columns();

-- 3. Canteens
CREATE TABLE IF NOT EXISTS public.canteens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id uuid NOT NULL REFERENCES public.colleges(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  description text,
  location_label text NOT NULL DEFAULT '',
  tagline text NOT NULL DEFAULT '',
  estimated_pickup_minutes integer NOT NULL DEFAULT 12 CHECK (estimated_pickup_minutes BETWEEN 1 AND 120),
  operating_hours text,
  closed_notice text,
  is_active boolean NOT NULL DEFAULT true,
  is_open boolean NOT NULL DEFAULT true,
  token_prefix text NOT NULL DEFAULT 'Q' CHECK (char_length(btrim(token_prefix)) BETWEEN 1 AND 3),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_canteens_college_active
  ON public.canteens (college_id, is_active, is_open);

CREATE TRIGGER trg_canteens_updated_at
  BEFORE UPDATE ON public.canteens
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Canteen Staff assignments
CREATE TABLE IF NOT EXISTS public.canteen_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canteen_id uuid NOT NULL REFERENCES public.canteens(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  staff_role text NOT NULL DEFAULT 'canteen_staff' CHECK (
    staff_role IN ('canteen_owner', 'canteen_staff')
  ),
  is_active boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (canteen_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_canteen_staff_user_active
  ON public.canteen_staff (user_id, is_active);

-- 5. Menu Categories
CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canteen_id uuid NOT NULL REFERENCES public.canteens(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 50),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (canteen_id, name)
);

CREATE INDEX IF NOT EXISTS idx_menu_categories_canteen_sort
  ON public.menu_categories (canteen_id, sort_order);

CREATE TRIGGER trg_menu_categories_updated_at
  BEFORE UPDATE ON public.menu_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Menu Items (integer paise only)
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canteen_id uuid NOT NULL REFERENCES public.canteens(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.menu_categories(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 50),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 150),
  description text,
  price_paise integer NOT NULL CHECK (price_paise > 0),
  is_available boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  unavailable_reason text,
  prep_time_minutes integer NOT NULL DEFAULT 8 CHECK (prep_time_minutes BETWEEN 0 AND 120),
  is_veg boolean NOT NULL DEFAULT true,
  is_popular boolean NOT NULL DEFAULT false,
  visual_variant text NOT NULL DEFAULT 'dessert-placeholder',
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_canteen_active
  ON public.menu_items (canteen_id, is_active, is_available);

CREATE INDEX IF NOT EXISTS idx_menu_items_popular
  ON public.menu_items (canteen_id, is_popular)
  WHERE is_active = true AND is_popular = true;

CREATE TRIGGER trg_menu_items_updated_at
  BEFORE UPDATE ON public.menu_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Orders (canonical S3-S5 lifecycle + integer paise)
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  pickup_token text NOT NULL,
  student_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  customer_display_name text NOT NULL DEFAULT 'Campus Student',
  college_id uuid NOT NULL REFERENCES public.colleges(id),
  canteen_id uuid NOT NULL REFERENCES public.canteens(id),
  status text NOT NULL DEFAULT 'PLACED' CHECK (
    status IN (
      'PLACED',
      'ACCEPTED',
      'PREPARING',
      'READY_FOR_PICKUP',
      'COMPLETED',
      'CANCELLED',
      'REJECTED'
    )
  ),
  payment_method text NOT NULL DEFAULT 'PAY_AT_COUNTER' CHECK (
    payment_method IN ('PAY_AT_COUNTER')
  ),
  payment_status text NOT NULL DEFAULT 'PENDING' CHECK (
    payment_status IN ('PENDING', 'COLLECTED_AT_COUNTER', 'CANCELLED')
  ),
  subtotal_paise integer NOT NULL CHECK (subtotal_paise >= 0),
  charges_paise integer NOT NULL DEFAULT 0 CHECK (charges_paise >= 0),
  total_paise integer NOT NULL CHECK (
    total_paise > 0 AND total_paise = subtotal_paise + charges_paise
  ),
  idempotency_key text NOT NULL,
  cancellation_reason text,
  rejection_reason text,
  estimated_pickup_minutes integer NOT NULL DEFAULT 12,
  accepted_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  rejected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_orders_student_created
  ON public.orders (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_canteen_status_created
  ON public.orders (canteen_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_college_created
  ON public.orders (college_id, created_at DESC);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Order Items (immutable menu snapshots in integer paise)
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name text NOT NULL CHECK (char_length(btrim(item_name)) >= 1),
  unit_price_paise integer NOT NULL CHECK (unit_price_paise > 0),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  line_total_paise integer NOT NULL CHECK (line_total_paise = unit_price_paise * quantity),
  is_veg boolean NOT NULL DEFAULT true,
  visual_variant text NOT NULL DEFAULT 'dessert-placeholder',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

-- 9. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (
    type IN (
      'ORDER_PLACED',
      'ORDER_ACCEPTED',
      'ORDER_PREPARING',
      'ORDER_READY',
      'ORDER_COMPLETED',
      'ORDER_CANCELLED',
      'ORDER_REJECTED',
      'GENERAL',
      'PROMOTIONAL'
    )
  ),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 400),
  related_order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  action_route text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  dedup_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read)
  WHERE is_read = false;

-- Prevent clients from tampering with notification payload fields on mark-as-read UPDATE
CREATE OR REPLACE FUNCTION public.protect_notification_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF v_role IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.type IS DISTINCT FROM OLD.type
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.message IS DISTINCT FROM OLD.message
       OR NEW.related_order_id IS DISTINCT FROM OLD.related_order_id
       OR NEW.action_route IS DISTINCT FROM OLD.action_route
       OR NEW.dedup_key IS DISTINCT FROM OLD.dedup_key
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Only read status can be updated on notifications';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notifications_protect_columns
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.protect_notification_columns();

-- 10. Notification Preferences
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_placed boolean NOT NULL DEFAULT true,
  order_accepted boolean NOT NULL DEFAULT true,
  order_preparing boolean NOT NULL DEFAULT true,
  order_ready boolean NOT NULL DEFAULT true,
  order_completed boolean NOT NULL DEFAULT true,
  order_cancelled_or_rejected boolean NOT NULL DEFAULT true,
  general_announcements boolean NOT NULL DEFAULT true,
  promotional_offers boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10b. Future Device Push Tokens (schema ready for S5+ push credentials)
CREATE TABLE IF NOT EXISTS public.device_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  expo_push_token text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_device_push_tokens_user_active
  ON public.device_push_tokens (user_id, is_active);

CREATE TRIGGER trg_device_push_tokens_updated_at
  BEFORE UPDATE ON public.device_push_tokens
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Audit Logs (append-only via trusted server/RPCs)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON public.audit_logs (entity_type, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON public.audit_logs (created_at DESC);

-- Auto-create Student profile & default notification preferences on auth signup.
-- Role is ALWAYS forced to 'student' regardless of user_metadata!
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_display_name text;
  v_raw_college text;
  v_college_id uuid := NULL;
BEGIN
  v_display_name := NULLIF(btrim(coalesce(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'display_name',
    split_part(coalesce(NEW.email, ''), '@', 1),
    'Campus Student'
  )), '');

  IF v_display_name IS NULL OR char_length(v_display_name) < 2 THEN
    v_display_name := 'Campus Student';
  END IF;
  v_display_name := left(v_display_name, 100);

  v_raw_college := NULLIF(btrim(coalesce(NEW.raw_user_meta_data->>'selected_college_id', '')), '');
  IF v_raw_college IS NOT NULL AND v_raw_college ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT c.id INTO v_college_id
    FROM public.colleges c
    WHERE c.id = v_raw_college::uuid AND c.is_active = true;
  END IF;

  INSERT INTO public.profiles (
    id,
    role,
    display_name,
    email,
    selected_college_id
  )
  VALUES (
    NEW.id,
    'student',
    v_display_name,
    NEW.email,
    v_college_id
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

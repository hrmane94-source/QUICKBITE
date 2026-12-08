-- =============================================================================
-- QuickBite S6 Migration: Razorpay Online Payments, Security Guards & ADCET Pilot
-- =============================================================================

-- 1. Canteen payment capability & pilot flags
ALTER TABLE public.canteens
  ADD COLUMN IF NOT EXISTS is_pilot boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS online_payments_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS counter_payments_enabled boolean NOT NULL DEFAULT false;

-- Protect sensitive canteen governance columns from non-admin staff updates
CREATE OR REPLACE FUNCTION public.protect_canteen_security_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF v_role IN ('authenticated', 'anon') AND NOT public.is_platform_admin() THEN
    IF NEW.college_id IS DISTINCT FROM OLD.college_id THEN
      RAISE EXCEPTION 'Only platform admins can reassign canteen college';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Only platform admins can activate or deactivate outlets';
    END IF;
    IF NEW.is_pilot IS DISTINCT FROM OLD.is_pilot THEN
      RAISE EXCEPTION 'Only platform admins can change pilot configuration';
    END IF;
    IF NEW.online_payments_enabled IS DISTINCT FROM OLD.online_payments_enabled
       OR NEW.counter_payments_enabled IS DISTINCT FROM OLD.counter_payments_enabled THEN
      RAISE EXCEPTION 'Only platform admins can change canteen payment capabilities';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_canteens_protect_security ON public.canteens;
CREATE TRIGGER trg_canteens_protect_security
  BEFORE UPDATE ON public.canteens
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_canteen_security_columns();

-- 2. Extend public.orders for online Razorpay lifecycle while preserving historical data
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS refunded_at timestamptz,
  ADD COLUMN IF NOT EXISTS active_razorpay_order_id text,
  ADD COLUMN IF NOT EXISTS active_razorpay_payment_id text,
  ADD COLUMN IF NOT EXISTS payment_gateway_notes jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check CHECK (
    status IN (
      'PAYMENT_PENDING',
      'PLACED',
      'ACCEPTED',
      'PREPARING',
      'READY_FOR_PICKUP',
      'COMPLETED',
      'CANCELLED',
      'REJECTED'
    )
  );

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_method_check CHECK (
    payment_method IN ('PAY_AT_COUNTER', 'RAZORPAY')
  );

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check CHECK (
    payment_status IN (
      'PENDING',
      'AUTHORIZED',
      'CAPTURED',
      'FAILED',
      'REFUNDED',
      'COLLECTED_AT_COUNTER',
      'CANCELLED'
    )
  );

CREATE INDEX IF NOT EXISTS idx_orders_active_razorpay_order_id
  ON public.orders (active_razorpay_order_id)
  WHERE active_razorpay_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_canteen_queue
  ON public.orders (canteen_id, status, created_at DESC)
  WHERE status <> 'PAYMENT_PENDING';

-- 3. Payment Attempts table (server-side financial ledger & Razorpay mapping)
CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  canteen_id uuid NOT NULL REFERENCES public.canteens(id),
  provider text NOT NULL DEFAULT 'RAZORPAY' CHECK (provider IN ('RAZORPAY')),
  attempt_number integer NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status text NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED')
  ),
  razorpay_order_id text NOT NULL UNIQUE,
  razorpay_payment_id text UNIQUE,
  razorpay_signature text,
  payment_method_detail text,
  verified_via text CHECK (
    verified_via IS NULL OR verified_via IN ('CLIENT_SIGNATURE', 'WEBHOOK', 'STATUS_API')
  ),
  failure_code text,
  failure_reason text,
  authorized_at timestamptz,
  captured_at timestamptz,
  failed_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, attempt_number)
);

CREATE UNIQUE INDEX IF NOT EXISTS uidx_payment_attempts_active_order
  ON public.payment_attempts (order_id)
  WHERE status IN ('PENDING', 'AUTHORIZED', 'CAPTURED');

CREATE INDEX IF NOT EXISTS idx_payment_attempts_student_created
  ON public.payment_attempts (student_id, created_at DESC)
  WHERE student_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_attempts_canteen_status
  ON public.payment_attempts (canteen_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_payment_attempts_updated_at ON public.payment_attempts;
CREATE TRIGGER trg_payment_attempts_updated_at
  BEFORE UPDATE ON public.payment_attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payment_attempts_select_student_staff_or_admin ON public.payment_attempts;
CREATE POLICY payment_attempts_select_student_staff_or_admin
  ON public.payment_attempts
  FOR SELECT
  TO authenticated
  USING (
    ((SELECT auth.uid()) = student_id)
    OR public.is_canteen_staff_for(canteen_id)
    OR public.is_platform_admin()
  );

REVOKE ALL ON public.payment_attempts FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.payment_attempts FROM authenticated;
GRANT SELECT ON public.payment_attempts TO authenticated;
GRANT ALL ON public.payment_attempts TO service_role;

ALTER TABLE public.payment_attempts REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payment_attempts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_attempts;
  END IF;
END $$;

-- 4. Webhook Events table (idempotent Razorpay webhook deduplication & audit)
CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'RAZORPAY' CHECK (provider IN ('RAZORPAY')),
  event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  razorpay_order_id text,
  razorpay_payment_id text,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  payload_hash text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processing_status text NOT NULL DEFAULT 'RECEIVED' CHECK (
    processing_status IN ('RECEIVED', 'PROCESSED', 'IGNORED_DUPLICATE', 'IGNORED_OUT_OF_ORDER', 'ERROR')
  ),
  processing_note text,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_rzp_order
  ON public.payment_webhook_events (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_webhook_events_order_id
  ON public.payment_webhook_events (order_id)
  WHERE order_id IS NOT NULL;

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payment_webhook_events_admin_read ON public.payment_webhook_events;
CREATE POLICY payment_webhook_events_admin_read
  ON public.payment_webhook_events
  FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());

REVOKE ALL ON public.payment_webhook_events FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.payment_webhook_events FROM authenticated;
GRANT SELECT ON public.payment_webhook_events TO authenticated;
GRANT ALL ON public.payment_webhook_events TO service_role;

-- 5. Tighten RLS on public.orders & public.order_items so canteen staff NEVER see unpaid/PAYMENT_PENDING online orders
DROP POLICY IF EXISTS orders_select_student_staff_or_admin ON public.orders;
CREATE POLICY orders_select_student_staff_or_admin
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    ((SELECT auth.uid()) = student_id)
    OR (
      public.is_canteen_staff_for(canteen_id)
      AND status <> 'PAYMENT_PENDING'
      AND (
        payment_method = 'PAY_AT_COUNTER'
        OR payment_status IN ('CAPTURED', 'REFUNDED')
      )
    )
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS order_items_select_via_order ON public.order_items;
CREATE POLICY order_items_select_via_order
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          ((SELECT auth.uid()) = o.student_id)
          OR (
            public.is_canteen_staff_for(o.canteen_id)
            AND o.status <> 'PAYMENT_PENDING'
            AND (
              o.payment_method = 'PAY_AT_COUNTER'
              OR o.payment_status IN ('CAPTURED', 'REFUNDED')
            )
          )
          OR public.is_platform_admin()
        )
    )
  );

-- 6. Internal shared helper for validating & inserting an order (counter or online payment pending)
CREATE OR REPLACE FUNCTION public._create_validated_order(
  p_student_id uuid,
  p_canteen_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_canteen public.canteens%ROWTYPE;
  v_college public.colleges%ROWTYPE;
  v_existing_order public.orders%ROWTYPE;
  v_idem text;
  v_elem jsonb;
  v_item_id uuid;
  v_qty integer;
  v_item_quantities jsonb := '{}'::jsonb;
  v_distinct_ids uuid[] := ARRAY[]::uuid[];
  v_menu_row public.menu_items%ROWTYPE;
  v_subtotal_paise integer := 0;
  v_charges_paise constant integer := 0;
  v_total_paise integer := 0;
  v_order_id uuid;
  v_order_number text;
  v_pickup_token text;
  v_order_row public.orders%ROWTYPE;
  v_items_json jsonb;
  v_attempt integer := 0;
  v_initial_status text;
BEGIN
  IF p_student_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order' USING ERRCODE = '42501';
  END IF;

  IF p_payment_method NOT IN ('PAY_AT_COUNTER', 'RAZORPAY') THEN
    RAISE EXCEPTION 'Unsupported payment method %', p_payment_method USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles p
  WHERE p.id = p_student_id AND p.is_deleted = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student profile not found or inactive' USING ERRCODE = 'P0002';
  END IF;

  v_idem := coalesce(NULLIF(btrim(p_idempotency_key), ''), gen_random_uuid()::text);
  IF char_length(v_idem) > 120 THEN
    RAISE EXCEPTION 'Invalid idempotency key' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing_order
  FROM public.orders o
  WHERE o.student_id = p_student_id AND o.idempotency_key = v_idem;

  IF FOUND THEN
    SELECT coalesce(jsonb_agg(row_to_json(oi.*) ORDER BY oi.created_at), '[]'::jsonb)
    INTO v_items_json
    FROM public.order_items oi
    WHERE oi.order_id = v_existing_order.id;

    RETURN jsonb_build_object(
      'order', row_to_json(v_existing_order)::jsonb,
      'items', v_items_json,
      'canteen_name', coalesce((SELECT c.name FROM public.canteens c WHERE c.id = v_existing_order.canteen_id), 'Canteen'),
      'canteen_location', coalesce((SELECT c.location_label FROM public.canteens c WHERE c.id = v_existing_order.canteen_id), ''),
      'campus_label', coalesce((SELECT col.short_label FROM public.colleges col WHERE col.id = v_existing_order.college_id), '')
    );
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty' USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'Too many line items in a single order' USING ERRCODE = '22023';
  END IF;

  FOR v_elem IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_item_id := NULLIF(btrim(coalesce(v_elem->>'menuItemId', '')), '')::uuid;
    v_qty := (v_elem->>'quantity')::integer;

    IF v_item_id IS NULL OR v_qty IS NULL OR v_qty < 1 OR v_qty > 10 THEN
      RAISE EXCEPTION 'Invalid item or quantity (allowed 1..10)' USING ERRCODE = '22023';
    END IF;

    IF v_item_quantities ? v_item_id::text THEN
      v_qty := (v_item_quantities->>v_item_id::text)::integer + v_qty;
      IF v_qty > 10 THEN
        RAISE EXCEPTION 'Maximum 10 units per item exceeded' USING ERRCODE = '22023';
      END IF;
    ELSE
      v_distinct_ids := array_append(v_distinct_ids, v_item_id);
    END IF;

    v_item_quantities := jsonb_set(v_item_quantities, ARRAY[v_item_id::text], to_jsonb(v_qty), true);
  END LOOP;

  SELECT * INTO v_canteen
  FROM public.canteens c
  WHERE c.id = p_canteen_id;

  IF NOT FOUND OR v_canteen.is_active = false THEN
    RAISE EXCEPTION 'Selected canteen is unavailable' USING ERRCODE = 'P0002';
  END IF;

  IF v_canteen.is_open = false THEN
    RAISE EXCEPTION 'Selected canteen is currently closed and not accepting orders' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_college
  FROM public.colleges col
  WHERE col.id = v_canteen.college_id AND col.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campus is currently inactive' USING ERRCODE = 'P0001';
  END IF;

  -- Validate college/canteen relationship against student profile selection
  IF v_profile.selected_college_id IS NOT NULL AND v_profile.selected_college_id IS DISTINCT FROM v_canteen.college_id THEN
    RAISE EXCEPTION 'Selected canteen does not belong to your active college campus' USING ERRCODE = '22023';
  END IF;

  IF p_payment_method = 'PAY_AT_COUNTER' AND v_canteen.counter_payments_enabled = false THEN
    RAISE EXCEPTION 'Pay at Counter is disabled for this pilot canteen. Please pay online using Razorpay.' USING ERRCODE = '22023';
  END IF;

  IF p_payment_method = 'RAZORPAY' AND v_canteen.online_payments_enabled = false THEN
    RAISE EXCEPTION 'Online Razorpay payments are currently unavailable for this canteen' USING ERRCODE = '22023';
  END IF;

  FOREACH v_item_id IN ARRAY v_distinct_ids LOOP
    SELECT * INTO v_menu_row
    FROM public.menu_items mi
    WHERE mi.id = v_item_id AND mi.canteen_id = p_canteen_id;

    IF NOT FOUND OR v_menu_row.is_active = false THEN
      RAISE EXCEPTION 'Menu item does not belong to the selected canteen' USING ERRCODE = '22023';
    END IF;

    IF v_menu_row.is_available = false THEN
      RAISE EXCEPTION 'Item "%" is currently sold out', v_menu_row.name USING ERRCODE = 'P0001';
    END IF;

    v_qty := (v_item_quantities->>v_item_id::text)::integer;
    v_subtotal_paise := v_subtotal_paise + (v_menu_row.price_paise * v_qty);
  END LOOP;

  v_total_paise := v_subtotal_paise + v_charges_paise;
  IF v_total_paise <= 0 THEN
    RAISE EXCEPTION 'Order total must be greater than zero' USING ERRCODE = '22023';
  END IF;

  LOOP
    v_attempt := v_attempt + 1;
    v_order_number := 'QB-' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYMMDD') || '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    v_pickup_token := public.generate_pickup_token(v_canteen.token_prefix);

    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders o WHERE o.order_number = v_order_number)
          AND NOT EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.canteen_id = p_canteen_id
              AND o.pickup_token = v_pickup_token
              AND o.created_at > now() - interval '12 hours'
              AND o.status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP')
          );

    IF v_attempt >= 8 THEN
      RAISE EXCEPTION 'Could not allocate unique order reference';
    END IF;
  END LOOP;

  v_initial_status := CASE
    WHEN p_payment_method = 'RAZORPAY' THEN 'PAYMENT_PENDING'
    ELSE 'PLACED'
  END;

  INSERT INTO public.orders (
    order_number,
    pickup_token,
    student_id,
    customer_display_name,
    college_id,
    canteen_id,
    status,
    payment_method,
    payment_status,
    subtotal_paise,
    charges_paise,
    total_paise,
    idempotency_key,
    estimated_pickup_minutes
  )
  VALUES (
    v_order_number,
    v_pickup_token,
    p_student_id,
    v_profile.display_name,
    v_canteen.college_id,
    p_canteen_id,
    v_initial_status,
    p_payment_method,
    'PENDING',
    v_subtotal_paise,
    v_charges_paise,
    v_total_paise,
    v_idem,
    v_canteen.estimated_pickup_minutes
  )
  RETURNING * INTO v_order_row;

  v_order_id := v_order_row.id;

  FOREACH v_item_id IN ARRAY v_distinct_ids LOOP
    SELECT * INTO v_menu_row FROM public.menu_items WHERE id = v_item_id;
    v_qty := (v_item_quantities->>v_item_id::text)::integer;

    INSERT INTO public.order_items (
      order_id,
      menu_item_id,
      item_name,
      unit_price_paise,
      quantity,
      line_total_paise,
      is_veg,
      visual_variant
    )
    VALUES (
      v_order_id,
      v_menu_row.id,
      v_menu_row.name,
      v_menu_row.price_paise,
      v_qty,
      v_menu_row.price_paise * v_qty,
      v_menu_row.is_veg,
      v_menu_row.visual_variant
    );
  END LOOP;

  IF p_payment_method = 'PAY_AT_COUNTER' THEN
    PERFORM public.insert_order_notification_if_enabled(
      p_student_id,
      v_order_id,
      v_order_row.order_number,
      v_order_row.pickup_token,
      v_canteen.name,
      'PLACED',
      NULL
    );
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    p_student_id,
    v_profile.role,
    CASE WHEN p_payment_method = 'RAZORPAY' THEN 'ONLINE_CHECKOUT_INITIATED' ELSE 'ORDER_PLACED' END,
    'order',
    v_order_id::text,
    jsonb_build_object(
      'canteen_id', p_canteen_id,
      'order_number', v_order_row.order_number,
      'payment_method', p_payment_method,
      'total_paise', v_order_row.total_paise
    )
  );

  SELECT coalesce(jsonb_agg(row_to_json(oi.*) ORDER BY oi.created_at), '[]'::jsonb)
  INTO v_items_json
  FROM public.order_items oi
  WHERE oi.order_id = v_order_id;

  RETURN jsonb_build_object(
    'order', row_to_json(v_order_row)::jsonb,
    'items', v_items_json,
    'canteen_name', v_canteen.name,
    'canteen_location', v_canteen.location_label,
    'campus_label', v_college.short_label
  );
END;
$$;

REVOKE ALL ON FUNCTION public._create_validated_order(uuid, uuid, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._create_validated_order(uuid, uuid, jsonb, text, text) TO service_role;

-- 7. Update public.place_order (client-callable RPC rejects counter attempts when counter_payments_enabled = false,
--    and rejects direct RAZORPAY bypassing Edge Function signature verification)
CREATE OR REPLACE FUNCTION public.place_order(
  p_canteen_id uuid,
  p_items jsonb,
  p_payment_method text DEFAULT 'PAY_AT_COUNTER',
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order' USING ERRCODE = '42501';
  END IF;

  IF p_payment_method = 'RAZORPAY' THEN
    RAISE EXCEPTION 'Online Razorpay orders must be created via create-razorpay-order Edge Function' USING ERRCODE = '22023';
  END IF;

  IF p_payment_method IS DISTINCT FROM 'PAY_AT_COUNTER' THEN
    RAISE EXCEPTION 'Unsupported payment method %', p_payment_method USING ERRCODE = '22023';
  END IF;

  RETURN public._create_validated_order(
    v_uid,
    p_canteen_id,
    p_items,
    'PAY_AT_COUNTER',
    p_idempotency_key
  );
END;
$$;

-- 8. Trusted Edge Function RPC for online order creation (service_role only)
CREATE OR REPLACE FUNCTION public.create_online_checkout_order(
  p_student_id uuid,
  p_canteen_id uuid,
  p_items jsonb,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN public._create_validated_order(
    p_student_id,
    p_canteen_id,
    p_items,
    'RAZORPAY',
    p_idempotency_key
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_online_checkout_order(uuid, uuid, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_online_checkout_order(uuid, uuid, jsonb, text) TO service_role;

-- 9. Trusted payment capture finalizer (service_role only; idempotent + row-locked)
CREATE OR REPLACE FUNCTION public.finalize_razorpay_payment_capture(
  p_order_id uuid,
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount_paise integer,
  p_verified_via text DEFAULT 'CLIENT_SIGNATURE',
  p_razorpay_signature text DEFAULT NULL,
  p_payment_method_detail text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_attempt public.payment_attempts%ROWTYPE;
  v_canteen_name text;
  v_promoted boolean := false;
BEGIN
  IF NULLIF(btrim(p_razorpay_order_id), '') IS NULL OR NULLIF(btrim(p_razorpay_payment_id), '') IS NULL THEN
    RAISE EXCEPTION 'Razorpay order and payment IDs are required' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_order.payment_method <> 'RAZORPAY' THEN
    RAISE EXCEPTION 'Order % is not a Razorpay order', v_order.id USING ERRCODE = 'P0001';
  END IF;

  IF v_order.total_paise IS DISTINCT FROM p_amount_paise THEN
    RAISE EXCEPTION 'Captured amount % paise does not match order total % paise',
      p_amount_paise, v_order.total_paise USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_attempt
  FROM public.payment_attempts pa
  WHERE pa.razorpay_order_id = p_razorpay_order_id
    AND pa.order_id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Matching payment attempt for Razorpay order % not found', p_razorpay_order_id USING ERRCODE = 'P0002';
  END IF;

  -- Idempotent / monotonic update on payment_attempts
  UPDATE public.payment_attempts
  SET
    status = CASE WHEN status = 'REFUNDED' THEN 'REFUNDED' ELSE 'CAPTURED' END,
    razorpay_payment_id = coalesce(razorpay_payment_id, p_razorpay_payment_id),
    razorpay_signature = coalesce(p_razorpay_signature, razorpay_signature),
    payment_method_detail = coalesce(p_payment_method_detail, payment_method_detail),
    verified_via = coalesce(verified_via, p_verified_via),
    authorized_at = coalesce(authorized_at, now()),
    captured_at = coalesce(captured_at, now()),
    failure_code = NULL,
    failure_reason = NULL
  WHERE id = v_attempt.id
  RETURNING * INTO v_attempt;

  -- Mark any superseded earlier failed/pending attempts safely untouched; promote order if still PAYMENT_PENDING
  IF v_order.status = 'PAYMENT_PENDING' THEN
    v_promoted := true;
  END IF;

  UPDATE public.orders
  SET
    status = CASE
      WHEN status = 'PAYMENT_PENDING' THEN 'PLACED'
      ELSE status
    END,
    payment_status = CASE
      WHEN payment_status = 'REFUNDED' THEN 'REFUNDED'
      ELSE 'CAPTURED'
    END,
    paid_at = coalesce(paid_at, now()),
    active_razorpay_order_id = p_razorpay_order_id,
    active_razorpay_payment_id = p_razorpay_payment_id
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  IF v_promoted THEN
    SELECT name INTO v_canteen_name FROM public.canteens WHERE id = v_order.canteen_id;

    PERFORM public.insert_order_notification_if_enabled(
      v_order.student_id,
      v_order.id,
      v_order.order_number,
      v_order.pickup_token,
      coalesce(v_canteen_name, 'Canteen'),
      'PLACED',
      NULL
    );

    INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
    VALUES (
      v_order.student_id,
      'service_role',
      'ORDER_PLACED',
      'order',
      v_order.id::text,
      jsonb_build_object(
        'canteen_id', v_order.canteen_id,
        'order_number', v_order.order_number,
        'payment_method', 'RAZORPAY',
        'razorpay_order_id', p_razorpay_order_id,
        'razorpay_payment_id', p_razorpay_payment_id,
        'total_paise', v_order.total_paise,
        'verified_via', p_verified_via
      )
    );
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_order.student_id,
    'service_role',
    'RAZORPAY_PAYMENT_CAPTURED',
    'payment_attempt',
    v_attempt.id::text,
    jsonb_build_object(
      'order_id', v_order.id,
      'razorpay_order_id', p_razorpay_order_id,
      'razorpay_payment_id', p_razorpay_payment_id,
      'amount_paise', p_amount_paise,
      'verified_via', p_verified_via,
      'promoted_to_placed', v_promoted
    )
  );

  RETURN jsonb_build_object(
    'order', row_to_json(v_order)::jsonb,
    'payment_attempt', row_to_json(v_attempt)::jsonb,
    'promoted', v_promoted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_razorpay_payment_capture(uuid, text, text, integer, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_razorpay_payment_capture(uuid, text, text, integer, text, text, text) TO service_role;

-- 10. Trusted non-capture state recorder (AUTHORIZED, FAILED, REFUNDED — monotonic & out-of-order safe)
CREATE OR REPLACE FUNCTION public.record_razorpay_payment_state(
  p_order_id uuid,
  p_razorpay_order_id text,
  p_target_payment_status text,
  p_razorpay_payment_id text DEFAULT NULL,
  p_verified_via text DEFAULT 'WEBHOOK',
  p_failure_code text DEFAULT NULL,
  p_failure_reason text DEFAULT NULL,
  p_payment_method_detail text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_attempt public.payment_attempts%ROWTYPE;
  v_applied boolean := false;
BEGIN
  IF p_target_payment_status NOT IN ('AUTHORIZED', 'FAILED', 'REFUNDED') THEN
    RAISE EXCEPTION 'Unsupported payment transition status %', p_target_payment_status USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_attempt
  FROM public.payment_attempts
  WHERE razorpay_order_id = p_razorpay_order_id AND order_id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment attempt not found for Razorpay order %', p_razorpay_order_id USING ERRCODE = 'P0002';
  END IF;

  IF p_target_payment_status = 'AUTHORIZED' THEN
    IF v_attempt.status = 'PENDING' THEN
      v_applied := true;
      UPDATE public.payment_attempts
      SET
        status = 'AUTHORIZED',
        razorpay_payment_id = coalesce(p_razorpay_payment_id, razorpay_payment_id),
        payment_method_detail = coalesce(p_payment_method_detail, payment_method_detail),
        verified_via = coalesce(verified_via, p_verified_via),
        authorized_at = coalesce(authorized_at, now())
      WHERE id = v_attempt.id
      RETURNING * INTO v_attempt;

      UPDATE public.orders
      SET
        payment_status = CASE WHEN payment_status = 'PENDING' THEN 'AUTHORIZED' ELSE payment_status END,
        active_razorpay_payment_id = coalesce(p_razorpay_payment_id, active_razorpay_payment_id)
      WHERE id = v_order.id
      RETURNING * INTO v_order;
    END IF;

  ELSIF p_target_payment_status = 'FAILED' THEN
    -- Never overwrite AUTHORIZED, CAPTURED, or REFUNDED with FAILED (out-of-order protection)
    IF v_attempt.status = 'PENDING' THEN
      v_applied := true;
      UPDATE public.payment_attempts
      SET
        status = 'FAILED',
        razorpay_payment_id = coalesce(p_razorpay_payment_id, razorpay_payment_id),
        payment_method_detail = coalesce(p_payment_method_detail, payment_method_detail),
        verified_via = coalesce(verified_via, p_verified_via),
        failure_code = left(coalesce(p_failure_code, 'PAYMENT_FAILED'), 80),
        failure_reason = left(coalesce(p_failure_reason, 'Payment failed or was declined.'), 300),
        failed_at = coalesce(failed_at, now())
      WHERE id = v_attempt.id
      RETURNING * INTO v_attempt;

      IF v_order.status = 'PAYMENT_PENDING' AND v_order.payment_status IN ('PENDING', 'FAILED') THEN
        UPDATE public.orders
        SET payment_status = 'FAILED'
        WHERE id = v_order.id
        RETURNING * INTO v_order;
      END IF;
    END IF;

  ELSIF p_target_payment_status = 'REFUNDED' THEN
    IF v_attempt.status IN ('CAPTURED', 'AUTHORIZED') THEN
      v_applied := true;
      UPDATE public.payment_attempts
      SET
        status = 'REFUNDED',
        refunded_at = coalesce(refunded_at, now())
      WHERE id = v_attempt.id
      RETURNING * INTO v_attempt;

      UPDATE public.orders
      SET
        payment_status = 'REFUNDED',
        refunded_at = coalesce(refunded_at, now())
      WHERE id = v_order.id
      RETURNING * INTO v_order;
    END IF;
  END IF;

  IF v_applied THEN
    INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
    VALUES (
      v_order.student_id,
      'service_role',
      'RAZORPAY_PAYMENT_' || p_target_payment_status,
      'payment_attempt',
      v_attempt.id::text,
      jsonb_build_object(
        'order_id', v_order.id,
        'razorpay_order_id', p_razorpay_order_id,
        'razorpay_payment_id', p_razorpay_payment_id,
        'verified_via', p_verified_via,
        'failure_code', p_failure_code
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'applied', v_applied,
    'order', row_to_json(v_order)::jsonb,
    'payment_attempt', row_to_json(v_attempt)::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_razorpay_payment_state(uuid, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_razorpay_payment_state(uuid, text, text, text, text, text, text, text) TO service_role;

-- 11. Harden transition_order_status against unpaid online orders & payment overwrites
CREATE OR REPLACE FUNCTION public.transition_order_status(
  p_order_id uuid,
  p_target_status text,
  p_reason text DEFAULT NULL,
  p_mark_payment_collected boolean DEFAULT false
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_actor_role text := public.current_user_role();
  v_order public.orders%ROWTYPE;
  v_canteen_name text;
  v_is_staff boolean := false;
  v_is_admin boolean := public.is_platform_admin();
  v_updated public.orders%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_order.status IN ('COMPLETED', 'CANCELLED', 'REJECTED') THEN
    RAISE EXCEPTION 'Order is in terminal status % and cannot be modified', v_order.status USING ERRCODE = 'P0001';
  END IF;

  v_is_staff := public.is_canteen_staff_for(v_order.canteen_id);

  IF p_target_status = 'CANCELLED' THEN
    IF v_order.student_id IS DISTINCT FROM v_uid AND NOT v_is_admin THEN
      RAISE EXCEPTION 'Only the ordering student may cancel this order' USING ERRCODE = '42501';
    END IF;
    IF v_order.status NOT IN ('PAYMENT_PENDING', 'PLACED', 'ACCEPTED') THEN
      RAISE EXCEPTION 'Orders cannot be cancelled once food preparation has started' USING ERRCODE = 'P0001';
    END IF;
  ELSIF p_target_status IN ('ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'REJECTED') THEN
    IF NOT v_is_staff AND NOT v_is_admin THEN
      RAISE EXCEPTION 'Only authorized staff for this canteen can advance orders' USING ERRCODE = '42501';
    END IF;

    IF v_order.status = 'PAYMENT_PENDING' THEN
      RAISE EXCEPTION 'Unpaid online checkout orders cannot enter the kitchen queue or be modified by staff' USING ERRCODE = 'P0001';
    END IF;

    IF p_target_status <> 'REJECTED'
       AND v_order.payment_method = 'RAZORPAY'
       AND v_order.payment_status <> 'CAPTURED' THEN
      RAISE EXCEPTION 'Cannot advance online order with uncaptured payment status %', v_order.payment_status USING ERRCODE = 'P0001';
    END IF;

    IF p_mark_payment_collected AND v_order.payment_method <> 'PAY_AT_COUNTER' THEN
      RAISE EXCEPTION 'Cannot mark an online Razorpay order as collected at counter' USING ERRCODE = 'P0001';
    END IF;

    IF p_target_status = 'ACCEPTED' AND v_order.status <> 'PLACED' THEN
      RAISE EXCEPTION 'Invalid transition from % to ACCEPTED', v_order.status USING ERRCODE = 'P0001';
    ELSIF p_target_status = 'REJECTED' AND v_order.status <> 'PLACED' THEN
      RAISE EXCEPTION 'Only PLACED orders can be rejected' USING ERRCODE = 'P0001';
    ELSIF p_target_status = 'PREPARING' AND v_order.status <> 'ACCEPTED' THEN
      RAISE EXCEPTION 'Order must be ACCEPTED before PREPARING' USING ERRCODE = 'P0001';
    ELSIF p_target_status = 'READY_FOR_PICKUP' AND v_order.status <> 'PREPARING' THEN
      RAISE EXCEPTION 'Order must be PREPARING before READY_FOR_PICKUP' USING ERRCODE = 'P0001';
    ELSIF p_target_status = 'COMPLETED' AND v_order.status <> 'READY_FOR_PICKUP' THEN
      RAISE EXCEPTION 'Order must be READY_FOR_PICKUP before COMPLETED' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported target order status %', p_target_status USING ERRCODE = '22023';
  END IF;

  UPDATE public.orders
  SET
    status = p_target_status,
    cancellation_reason = CASE
      WHEN p_target_status = 'CANCELLED' THEN coalesce(NULLIF(btrim(p_reason), ''), 'Cancelled by student before preparation started')
      ELSE cancellation_reason
    END,
    rejection_reason = CASE
      WHEN p_target_status = 'REJECTED' THEN coalesce(NULLIF(btrim(p_reason), ''), 'Declined by canteen staff')
      ELSE rejection_reason
    END,
    -- CRITICAL: Preserve CAPTURED / REFUNDED / COLLECTED_AT_COUNTER states when an order is cancelled/rejected
    payment_status = CASE
      WHEN p_target_status IN ('CANCELLED', 'REJECTED') THEN
        CASE
          WHEN payment_status IN ('CAPTURED', 'REFUNDED', 'COLLECTED_AT_COUNTER') THEN payment_status
          ELSE 'CANCELLED'
        END
      WHEN p_target_status = 'COMPLETED' AND p_mark_payment_collected AND payment_method = 'PAY_AT_COUNTER' THEN 'COLLECTED_AT_COUNTER'
      ELSE payment_status
    END,
    accepted_at = CASE WHEN p_target_status = 'ACCEPTED' THEN now() ELSE accepted_at END,
    preparing_at = CASE WHEN p_target_status = 'PREPARING' THEN now() ELSE preparing_at END,
    ready_at = CASE WHEN p_target_status = 'READY_FOR_PICKUP' THEN now() ELSE ready_at END,
    completed_at = CASE WHEN p_target_status = 'COMPLETED' THEN now() ELSE completed_at END,
    cancelled_at = CASE WHEN p_target_status = 'CANCELLED' THEN now() ELSE cancelled_at END,
    rejected_at = CASE WHEN p_target_status = 'REJECTED' THEN now() ELSE rejected_at END
  WHERE id = p_order_id
  RETURNING * INTO v_updated;

  -- Skip customer order-cancelled notification for abandoned PAYMENT_PENDING drafts that never entered queue
  IF v_order.status <> 'PAYMENT_PENDING' THEN
    SELECT name INTO v_canteen_name FROM public.canteens WHERE id = v_order.canteen_id;

    PERFORM public.insert_order_notification_if_enabled(
      v_updated.student_id,
      v_updated.id,
      v_updated.order_number,
      v_updated.pickup_token,
      coalesce(v_canteen_name, 'Canteen'),
      p_target_status,
      coalesce(v_updated.cancellation_reason, v_updated.rejection_reason)
    );
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    v_actor_role,
    'ORDER_STATUS_' || p_target_status,
    'order',
    v_updated.id::text,
    jsonb_build_object(
      'from_status', v_order.status,
      'to_status', p_target_status,
      'reason', p_reason,
      'payment_method', v_updated.payment_method,
      'payment_status', v_updated.payment_status
    )
  );

  RETURN v_updated;
END;
$$;

-- 12. Restrict counter-payment collection strictly to PAY_AT_COUNTER orders
CREATE OR REPLACE FUNCTION public.mark_counter_payment_collected(p_order_id uuid)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.orders%ROWTYPE;
  v_updated public.orders%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_canteen_staff_for(v_order.canteen_id) AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Unauthorized staff operation' USING ERRCODE = '42501';
  END IF;

  IF v_order.payment_method <> 'PAY_AT_COUNTER' THEN
    RAISE EXCEPTION 'Counter payment collection applies only to PAY_AT_COUNTER orders' USING ERRCODE = 'P0001';
  END IF;

  IF v_order.status IN ('CANCELLED', 'REJECTED') THEN
    RAISE EXCEPTION 'Cannot mark a cancelled or rejected order as paid' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.orders
  SET payment_status = 'COLLECTED_AT_COUNTER'
  WHERE id = p_order_id
  RETURNING * INTO v_updated;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    public.current_user_role(),
    'COUNTER_PAYMENT_COLLECTED',
    'order',
    v_updated.id::text,
    jsonb_build_object('total_paise', v_updated.total_paise)
  );

  RETURN v_updated;
END;
$$;

-- 13. Non-destructive Pilot Configuration:
--     Deactivate all demo canteens & demo colleges (preserving historical orders/FKs),
--     and stage ADCET & ADCET Chougule's Cafe cleanly in onboarding state (no fabricated menu/hours/staff).
UPDATE public.canteens
SET
  is_active = false,
  is_open = false,
  is_pilot = false,
  counter_payments_enabled = false
WHERE id IN (
  '22222222-2222-4222-8222-222222222201',
  '22222222-2222-4222-8222-222222222202',
  '22222222-2222-4222-8222-222222222203',
  '22222222-2222-4222-8222-222222222204'
);

UPDATE public.colleges
SET is_active = false
WHERE id IN (
  '11111111-1111-4111-8111-111111111101',
  '11111111-1111-4111-8111-111111111102',
  '11111111-1111-4111-8111-111111111103'
);

INSERT INTO public.colleges (id, name, short_label, slug, city, state, is_active)
VALUES (
  '11111111-1111-4111-8111-111111111104',
  'ADCET',
  'ADCET',
  'adcet',
  'Maharashtra',
  'Maharashtra',
  true
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  short_label = EXCLUDED.short_label,
  slug = EXCLUDED.slug,
  is_active = EXCLUDED.is_active;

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
  is_pilot,
  online_payments_enabled,
  counter_payments_enabled,
  token_prefix
)
VALUES (
  '22222222-2222-4222-8222-222222222205',
  '11111111-1111-4111-8111-111111111104',
  'ADCET Chougule''s Cafe',
  NULL,
  '',
  'ADCET Pilot Canteen',
  12,
  NULL,
  'Pilot onboarding in progress — verified menu, hours, and location details will be published prior to launch.',
  false,
  false,
  true,
  true,
  false,
  'A'
)
ON CONFLICT (id) DO UPDATE SET
  college_id = EXCLUDED.college_id,
  name = EXCLUDED.name,
  is_pilot = true,
  online_payments_enabled = true,
  counter_payments_enabled = false;

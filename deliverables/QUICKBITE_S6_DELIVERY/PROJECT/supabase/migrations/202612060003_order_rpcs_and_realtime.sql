-- =============================================================================
-- QuickBite Migration 0003: Authoritative Order RPCs & Realtime Publication
-- =============================================================================

-- Helper to generate unpredictable 4-character alphanumeric pickup token using CSPRNG UUID bytes
CREATE OR REPLACE FUNCTION public.generate_pickup_token(p_prefix text)
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  v_code text := '';
  v_idx integer;
BEGIN
  FOR i IN 0..3 LOOP
    v_idx := (get_byte(v_bytes, i) % 32) + 1;
    v_code := v_code || substr(v_alphabet, v_idx, 1);
  END LOOP;
  RETURN upper(left(coalesce(NULLIF(btrim(p_prefix), ''), 'Q'), 3)) || '-' || v_code;
END;
$$;

-- Helper to check preference & create deduplicated order notifications
CREATE OR REPLACE FUNCTION public.insert_order_notification_if_enabled(
  p_user_id uuid,
  p_order_id uuid,
  p_order_number text,
  p_pickup_token text,
  p_canteen_name text,
  p_status text,
  p_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_prefs public.notification_preferences%ROWTYPE;
  v_type text;
  v_title text;
  v_message text;
  v_should_send boolean := true;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_prefs
  FROM public.notification_preferences np
  WHERE np.user_id = p_user_id;

  CASE p_status
    WHEN 'PLACED' THEN
      v_type := 'ORDER_PLACED';
      v_title := 'Order Placed • Token ' || p_pickup_token;
      v_message := p_canteen_name || ' received order ' || p_order_number || '.';
      v_should_send := coalesce(v_prefs.order_placed, true);
    WHEN 'ACCEPTED' THEN
      v_type := 'ORDER_ACCEPTED';
      v_title := 'Order Accepted • Token ' || p_pickup_token;
      v_message := p_canteen_name || ' accepted order ' || p_order_number || '.';
      v_should_send := coalesce(v_prefs.order_accepted, true);
    WHEN 'PREPARING' THEN
      v_type := 'ORDER_PREPARING';
      v_title := 'Preparing Your Order • Token ' || p_pickup_token;
      v_message := p_canteen_name || ' started preparing order ' || p_order_number || '.';
      v_should_send := coalesce(v_prefs.order_preparing, true);
    WHEN 'READY_FOR_PICKUP' THEN
      v_type := 'ORDER_READY';
      v_title := 'Ready for Pickup • Token ' || p_pickup_token;
      v_message := 'Collect your order from ' || p_canteen_name || ' using token ' || p_pickup_token || '.';
      v_should_send := coalesce(v_prefs.order_ready, true);
    WHEN 'COMPLETED' THEN
      v_type := 'ORDER_COMPLETED';
      v_title := 'Order Completed • ' || p_pickup_token;
      v_message := 'Order ' || p_order_number || ' from ' || p_canteen_name || ' has been collected.';
      v_should_send := coalesce(v_prefs.order_completed, true);
    WHEN 'CANCELLED' THEN
      v_type := 'ORDER_CANCELLED';
      v_title := 'Order Cancelled • ' || p_order_number;
      v_message := coalesce(NULLIF(btrim(p_reason), ''), 'Order ' || p_order_number || ' was cancelled before preparation started.');
      v_should_send := coalesce(v_prefs.order_cancelled_or_rejected, true);
    WHEN 'REJECTED' THEN
      v_type := 'ORDER_REJECTED';
      v_title := 'Order Rejected • ' || p_order_number;
      v_message := p_canteen_name || ' could not accept order ' || p_order_number || ': ' || coalesce(NULLIF(btrim(p_reason), ''), 'Kitchen unavailable.');
      v_should_send := coalesce(v_prefs.order_cancelled_or_rejected, true);
    ELSE
      RETURN;
  END CASE;

  IF NOT v_should_send THEN
    RETURN;
  END IF;

  INSERT INTO public.notifications (
    user_id,
    type,
    title,
    message,
    related_order_id,
    action_route,
    dedup_key
  )
  VALUES (
    p_user_id,
    v_type,
    left(v_title, 120),
    left(v_message, 400),
    p_order_id,
    '/order-tracking',
    p_order_id::text || ':' || p_status
  )
  ON CONFLICT (dedup_key) DO NOTHING;
END;
$$;

-- Server-authoritative atomic checkout RPC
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
  v_profile public.profiles%ROWTYPE;
  v_canteen public.canteens%ROWTYPE;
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
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order' USING ERRCODE = '42501';
  END IF;

  IF p_payment_method IS DISTINCT FROM 'PAY_AT_COUNTER' THEN
    RAISE EXCEPTION 'Only PAY_AT_COUNTER is enabled for the pilot' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_uid AND p.is_deleted = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student profile not found or inactive' USING ERRCODE = 'P0002';
  END IF;

  v_idem := coalesce(NULLIF(btrim(p_idempotency_key), ''), gen_random_uuid()::text);
  IF char_length(v_idem) > 120 THEN
    RAISE EXCEPTION 'Invalid idempotency key' USING ERRCODE = '22023';
  END IF;

  -- Idempotent replay protection
  SELECT * INTO v_existing_order
  FROM public.orders o
  WHERE o.student_id = v_uid AND o.idempotency_key = v_idem;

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

  -- Aggregate and validate client item IDs + quantities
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

  -- Validate canteen exists, is active, and is currently open
  SELECT * INTO v_canteen
  FROM public.canteens c
  WHERE c.id = p_canteen_id;

  IF NOT FOUND OR v_canteen.is_active = false THEN
    RAISE EXCEPTION 'Selected canteen is unavailable' USING ERRCODE = 'P0002';
  END IF;

  IF v_canteen.is_open = false THEN
    RAISE EXCEPTION 'Selected canteen is currently closed and not accepting orders' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.colleges col WHERE col.id = v_canteen.college_id AND col.is_active = true) THEN
    RAISE EXCEPTION 'Campus is currently inactive' USING ERRCODE = 'P0001';
  END IF;

  -- Verify every requested item belongs strictly to p_canteen_id, is active, and is available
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

  -- Generate unique order number and unpredictable pickup token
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
    v_uid,
    v_profile.display_name,
    v_canteen.college_id,
    p_canteen_id,
    'PLACED',
    'PAY_AT_COUNTER',
    'PENDING',
    v_subtotal_paise,
    v_charges_paise,
    v_total_paise,
    v_idem,
    v_canteen.estimated_pickup_minutes
  )
  RETURNING * INTO v_order_row;

  v_order_id := v_order_row.id;

  -- Snapshot immutable order items from authoritative server prices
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

  -- Persist initial student notification (respecting preference) & audit log
  PERFORM public.insert_order_notification_if_enabled(
    v_uid,
    v_order_id,
    v_order_row.order_number,
    v_order_row.pickup_token,
    v_canteen.name,
    'PLACED',
    NULL
  );

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    v_profile.role,
    'ORDER_PLACED',
    'order',
    v_order_id::text,
    jsonb_build_object(
      'canteen_id', p_canteen_id,
      'order_number', v_order_row.order_number,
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
    'campus_label', coalesce((SELECT col.short_label FROM public.colleges col WHERE col.id = v_canteen.college_id), '')
  );
END;
$$;

-- Server-authoritative canonical lifecycle transition RPC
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

  -- Authorization + FSM checks
  IF p_target_status = 'CANCELLED' THEN
    IF v_order.student_id IS DISTINCT FROM v_uid AND NOT v_is_admin THEN
      RAISE EXCEPTION 'Only the ordering student may cancel this order' USING ERRCODE = '42501';
    END IF;
    IF v_order.status NOT IN ('PLACED', 'ACCEPTED') THEN
      RAISE EXCEPTION 'Orders cannot be cancelled once food preparation has started' USING ERRCODE = 'P0001';
    END IF;
  ELSIF p_target_status IN ('ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'REJECTED') THEN
    IF NOT v_is_staff AND NOT v_is_admin THEN
      RAISE EXCEPTION 'Only authorized staff for this canteen can advance orders' USING ERRCODE = '42501';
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
    payment_status = CASE
      WHEN p_target_status IN ('CANCELLED', 'REJECTED') THEN 'CANCELLED'
      WHEN p_target_status = 'COMPLETED' AND p_mark_payment_collected THEN 'COLLECTED_AT_COUNTER'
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
      'payment_status', v_updated.payment_status
    )
  );

  RETURN v_updated;
END;
$$;

-- Staff workflow to mark counter payment settled separately or on pickup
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

REVOKE ALL ON FUNCTION public.generate_pickup_token(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.insert_order_notification_if_enabled(uuid, uuid, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.place_order(uuid, jsonb, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.transition_order_status(uuid, text, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_counter_payment_collected(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.place_order(uuid, jsonb, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_order_status(uuid, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_counter_payment_collected(uuid) TO authenticated;

-- Configure Realtime for live cross-app order/notification/menu updates
ALTER TABLE public.orders REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER TABLE public.menu_items REPLICA IDENTITY FULL;
ALTER TABLE public.canteens REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'orders') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'notifications') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'menu_items') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.menu_items;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'canteens') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.canteens;
  END IF;
END $$;

-- QuickBite S6 Migration 0008: Allow returning students with stale deactivated college IDs to order on active pilot campus

CREATE OR REPLACE FUNCTION public._create_validated_order(p_student_id uuid, p_canteen_id uuid, p_items jsonb, p_payment_method text, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  IF v_profile.selected_college_id IS NOT NULL
     AND v_profile.selected_college_id IS DISTINCT FROM v_canteen.college_id
     AND EXISTS (
       SELECT 1 FROM public.colleges prev_col
       WHERE prev_col.id = v_profile.selected_college_id AND prev_col.is_active = true
     ) THEN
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
    order_number, pickup_token, student_id, customer_display_name,
    college_id, canteen_id, status, payment_method, payment_status,
    subtotal_paise, charges_paise, total_paise, idempotency_key, estimated_pickup_minutes
  )
  VALUES (
    v_order_number, v_pickup_token, p_student_id, v_profile.display_name,
    v_canteen.college_id, p_canteen_id, v_initial_status, p_payment_method, 'PENDING',
    v_subtotal_paise, v_charges_paise, v_total_paise, v_idem, v_canteen.estimated_pickup_minutes
  )
  RETURNING * INTO v_order_row;

  v_order_id := v_order_row.id;

  FOREACH v_item_id IN ARRAY v_distinct_ids LOOP
    SELECT * INTO v_menu_row FROM public.menu_items WHERE id = v_item_id;
    v_qty := (v_item_quantities->>v_item_id::text)::integer;

    INSERT INTO public.order_items (
      order_id, menu_item_id, item_name, unit_price_paise,
      quantity, line_total_paise, is_veg, visual_variant
    )
    VALUES (
      v_order_id, v_menu_row.id, v_menu_row.name, v_menu_row.price_paise,
      v_qty, v_menu_row.price_paise * v_qty, v_menu_row.is_veg, v_menu_row.visual_variant
    );
  END LOOP;

  IF p_payment_method = 'PAY_AT_COUNTER' THEN
    PERFORM public.insert_order_notification_if_enabled(
      p_student_id, v_order_id, v_order_row.order_number, v_order_row.pickup_token,
      v_canteen.name, 'PLACED', NULL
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
$function$;

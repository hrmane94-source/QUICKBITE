import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  cashfreeApiRequest,
  type CashfreeOrderApiResponse,
  CORS_HEADERS,
  getCashfreeGatewayConfig,
  jsonError,
  paiseToCashfreeRupees,
} from '../_shared/cashfree.ts';

interface CreateOrderBody {
  canteenId?: string;
  items?: Array<{ menuItemId?: string; quantity?: number }>;
  idempotencyKey?: string;
  retryOrderId?: string;
  forceNewAttempt?: boolean;
}

function sanitizePhone(raw?: string | null): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length > 10) return digits.slice(-10);
  return '9999999999';
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonError(405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonError(
      500,
      'Missing Supabase runtime configuration.',
      'SERVER_MISCONFIGURED'
    );
  }

  const gatewayConfig = getCashfreeGatewayConfig();
  if (!gatewayConfig) {
    return jsonError(
      503,
      'Online payment gateway credentials (CASHFREE_APP_ID / CASHFREE_SECRET_KEY) are not configured on Supabase.',
      'GATEWAY_NOT_CONFIGURED'
    );
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonError(401, 'Missing Authorization bearer token.', 'UNAUTHORIZED');
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonError(401, 'Invalid or expired authentication session.', 'UNAUTHORIZED');
  }

  let body: CreateOrderBody;
  try {
    body = (await req.json()) as CreateOrderBody;
  } catch {
    return jsonError(400, 'Invalid JSON request payload.', 'INVALID_JSON');
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let orderRow: Record<string, unknown> | null = null;
  let canteenName = 'QuickBite Canteen';
  let canteenLocation = '';
  let campusLabel = '';

  if (body.retryOrderId) {
    const { data: existingOrder, error: orderErr } = await adminClient
      .from('orders')
      .select('*, canteens(name, location_label, is_active, is_open, online_payments_enabled), colleges(short_label)')
      .eq('id', body.retryOrderId)
      .maybeSingle();

    if (orderErr || !existingOrder) {
      return jsonError(404, 'Order not found for retry.', 'ORDER_NOT_FOUND');
    }
    if (existingOrder.student_id !== user.id) {
      return jsonError(403, 'You are not authorized to pay for this order.', 'FORBIDDEN');
    }
    if (existingOrder.payment_method !== 'CASHFREE') {
      return jsonError(400, 'Selected order does not use online Cashfree payment.', 'INVALID_PAYMENT_METHOD');
    }
    if (existingOrder.payment_status === 'CAPTURED' || existingOrder.status !== 'PAYMENT_PENDING') {
      return Response.json(
        {
          ok: true,
          alreadyCaptured: existingOrder.payment_status === 'CAPTURED',
          orderId: existingOrder.id,
          orderNumber: existingOrder.order_number,
          pickupToken: existingOrder.pickup_token,
          amountPaise: existingOrder.total_paise,
          currency: 'INR',
          orderStatus: existingOrder.status,
          paymentStatus: existingOrder.payment_status,
        },
        { status: 200, headers: CORS_HEADERS }
      );
    }

    const canteenInfo = existingOrder.canteens as Record<string, unknown> | null;
    if (!canteenInfo?.is_active || !canteenInfo?.is_open || !canteenInfo?.online_payments_enabled) {
      return jsonError(409, 'Canteen is currently closed or online payments are disabled.', 'CANTEEN_UNAVAILABLE');
    }

    orderRow = existingOrder;
    canteenName = typeof canteenInfo.name === 'string' ? canteenInfo.name : canteenName;
    canteenLocation =
      typeof canteenInfo.location_label === 'string' ? canteenInfo.location_label : canteenLocation;
    const colInfo = existingOrder.colleges as Record<string, unknown> | null;
    campusLabel = typeof colInfo?.short_label === 'string' ? colInfo.short_label : campusLabel;
  } else {
    const canteenId = body.canteenId?.trim();
    const items = body.items;
    const idempotencyKey = body.idempotencyKey?.trim();

    if (!canteenId || !Array.isArray(items) || items.length === 0) {
      return jsonError(400, 'canteenId and non-empty cart items are required.', 'INVALID_INPUT');
    }

    const { data: createdPayload, error: createErr } = await adminClient.rpc(
      'create_online_checkout_order',
      {
        p_student_id: user.id,
        p_canteen_id: canteenId,
        p_items: items,
        p_idempotency_key: idempotencyKey ?? null,
      }
    );

    if (createErr || !createdPayload) {
      return jsonError(
        400,
        createErr?.message ?? 'Could not validate order items or server pricing.',
        'ORDER_VALIDATION_FAILED'
      );
    }

    const payloadObj = createdPayload as {
      order?: Record<string, unknown>;
      canteen_name?: string;
      canteen_location?: string;
      campus_label?: string;
    };

    orderRow = payloadObj.order ?? null;
    canteenName = payloadObj.canteen_name ?? canteenName;
    canteenLocation = payloadObj.canteen_location ?? canteenLocation;
    campusLabel = payloadObj.campus_label ?? campusLabel;
  }

  if (!orderRow || typeof orderRow.id !== 'string') {
    return jsonError(500, 'Failed to initialize order record.', 'INTERNAL_ERROR');
  }

  const orderId = orderRow.id;
  const orderNumber = String(orderRow.order_number ?? '');
  const pickupToken = String(orderRow.pickup_token ?? '');
  const totalPaise = Number(orderRow.total_paise ?? 0);

  if (orderRow.payment_status === 'CAPTURED' || orderRow.status !== 'PAYMENT_PENDING') {
    return Response.json(
      {
        ok: true,
        alreadyCaptured: orderRow.payment_status === 'CAPTURED',
        orderId,
        orderNumber,
        pickupToken,
        amountPaise: totalPaise,
        currency: 'INR',
      },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  const { data: attempts } = await adminClient
    .from('payment_attempts')
    .select('*')
    .eq('order_id', orderId)
    .order('attempt_number', { ascending: false });

  const existingAttempts = attempts ?? [];
  const latestAttempt = existingAttempts[0];

  if (
    latestAttempt &&
    latestAttempt.provider === 'CASHFREE' &&
    latestAttempt.status === 'PENDING' &&
    latestAttempt.cf_order_id &&
    latestAttempt.payment_session_id &&
    !body.forceNewAttempt
  ) {
    return Response.json(
      {
        ok: true,
        reusedAttempt: true,
        orderId,
        orderNumber,
        pickupToken,
        amountPaise: latestAttempt.amount_paise,
        currency: 'INR',
        attemptId: latestAttempt.id,
        order_id: latestAttempt.cf_order_id,
        cf_order_id: latestAttempt.cf_order_id,
        payment_session_id: latestAttempt.payment_session_id,
        environment: gatewayConfig.environment,
        canteenName,
        canteenLocation,
        campusLabel,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  if (
    latestAttempt &&
    (latestAttempt.status === 'CAPTURED' || latestAttempt.status === 'AUTHORIZED')
  ) {
    return Response.json(
      {
        ok: true,
        alreadyAuthorized: latestAttempt.status === 'AUTHORIZED',
        alreadyCaptured: latestAttempt.status === 'CAPTURED',
        orderId,
        orderNumber,
        pickupToken,
        amountPaise: latestAttempt.amount_paise,
        currency: 'INR',
        order_id: latestAttempt.cf_order_id,
        cf_order_id: latestAttempt.cf_order_id,
        payment_session_id: latestAttempt.payment_session_id,
        environment: gatewayConfig.environment,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  if (latestAttempt && latestAttempt.status === 'PENDING' && body.forceNewAttempt) {
    await adminClient
      .from('payment_attempts')
      .update({
        status: 'FAILED',
        failure_code: 'RETRY_SUPERSEDED',
        failure_reason: 'Student initiated a new payment attempt.',
        failed_at: new Date().toISOString(),
      })
      .eq('id', latestAttempt.id)
      .eq('status', 'PENDING');
  }

  const nextAttemptNumber = (latestAttempt?.attempt_number ?? 0) + 1;
  const compactUuid = orderId.replace(/-/g, '').slice(0, 20);
  const cfOrderId = `qb_${compactUuid}_a${nextAttemptNumber}`;
  const orderAmountInr = paiseToCashfreeRupees(totalPaise);

  const { data: profileRow } = await adminClient
    .from('profiles')
    .select('display_name, email')
    .eq('id', user.id)
    .maybeSingle();

  const cfRes = await cashfreeApiRequest<CashfreeOrderApiResponse>(
    gatewayConfig,
    'POST',
    '/orders',
    {
      order_id: cfOrderId,
      order_amount: orderAmountInr,
      order_currency: 'INR',
      customer_details: {
        customer_id: user.id,
        customer_name:
          (typeof profileRow?.display_name === 'string' && profileRow.display_name.trim()) ||
          'QuickBite Student',
        customer_email:
          (typeof profileRow?.email === 'string' && profileRow.email.trim()) ||
          user.email ||
          undefined,
        customer_phone: sanitizePhone(
          typeof user.phone === 'string' ? user.phone : undefined
        ),
      },
      order_note: `QuickBite ${orderNumber} - ${canteenName}`,
      order_meta: {
        notify_url: `${supabaseUrl}/functions/v1/cashfree-webhook`,
      },
      order_tags: {
        quickbite_order_id: orderId,
        quickbite_order_number: orderNumber,
        canteen_id: String(orderRow.canteen_id ?? ''),
      },
    },
    {
      'x-idempotency-key': `${orderId}:a${nextAttemptNumber}`,
    }
  );

  if (!cfRes.ok || !cfRes.data.payment_session_id) {
    return jsonError(
      502,
      cfRes.ok
        ? 'Cashfree order response did not include a payment_session_id.'
        : cfRes.message,
      'CASHFREE_ORDER_CREATION_FAILED'
    );
  }

  const returnedOrderId = String(cfRes.data.order_id || cfOrderId);
  const paymentSessionId = String(cfRes.data.payment_session_id);

  const { data: attemptRow, error: insertAttemptErr } = await adminClient
    .from('payment_attempts')
    .insert({
      order_id: orderId,
      student_id: user.id,
      canteen_id: String(orderRow.canteen_id),
      provider: 'CASHFREE',
      attempt_number: nextAttemptNumber,
      amount_paise: totalPaise,
      currency: 'INR',
      status: 'PENDING',
      cf_order_id: returnedOrderId,
      payment_session_id: paymentSessionId,
      gateway_environment: gatewayConfig.environment,
    })
    .select('*')
    .single();

  if (insertAttemptErr || !attemptRow) {
    return jsonError(
      500,
      'Cashfree order created, but failed to persist internal payment attempt.',
      'ATTEMPT_PERSIST_FAILED'
    );
  }

  await adminClient
    .from('orders')
    .update({
      active_cf_order_id: returnedOrderId,
      active_payment_session_id: paymentSessionId,
    })
    .eq('id', orderId);

  return Response.json(
    {
      ok: true,
      orderId,
      orderNumber,
      pickupToken,
      amountPaise: totalPaise,
      currency: 'INR',
      attemptId: attemptRow.id,
      order_id: returnedOrderId,
      cf_order_id: returnedOrderId,
      payment_session_id: paymentSessionId,
      environment: gatewayConfig.environment,
      canteenName,
      canteenLocation,
      campusLabel,
    },
    { status: 200, headers: CORS_HEADERS }
  );
});

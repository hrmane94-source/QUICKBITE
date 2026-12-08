import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  CORS_HEADERS,
  getRazorpayGatewayConfig,
  jsonError,
  razorpayApiRequest,
  type RazorpayOrderApiResponse,
} from '../_shared/razorpay.ts';

interface CreateOrderBody {
  canteenId?: string;
  items?: Array<{ menuItemId?: string; quantity?: number }>;
  idempotencyKey?: string;
  retryOrderId?: string;
  forceNewAttempt?: boolean;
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

  const gatewayConfig = getRazorpayGatewayConfig();
  if (!gatewayConfig) {
    return jsonError(
      503,
      'Online payment gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on Supabase.',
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
    if (existingOrder.payment_method !== 'RAZORPAY') {
      return jsonError(400, 'Selected order does not use online Razorpay payment.', 'INVALID_PAYMENT_METHOD');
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
      typeof canteenInfo.location_label === 'string' ? canteenInfo.location_label : '';
    const colInfo = existingOrder.colleges as Record<string, unknown> | null;
    campusLabel = typeof colInfo?.short_label === 'string' ? colInfo.short_label : '';
  } else {
    if (!body.canteenId || !Array.isArray(body.items) || body.items.length === 0) {
      return jsonError(400, 'canteenId and non-empty items array are required.', 'INVALID_INPUT');
    }

    const { data: createdPayload, error: rpcError } = await adminClient.rpc(
      'create_online_checkout_order',
      {
        p_student_id: user.id,
        p_canteen_id: body.canteenId,
        p_items: body.items,
        p_idempotency_key: body.idempotencyKey?.trim() || null,
      }
    );

    if (rpcError || !createdPayload) {
      return jsonError(
        400,
        rpcError?.message || 'Unable to validate cart and create checkout order.',
        'ORDER_VALIDATION_FAILED'
      );
    }

    const typedPayload = createdPayload as {
      order: Record<string, unknown>;
      canteen_name?: string;
      canteen_location?: string;
      campus_label?: string;
    };
    orderRow = typedPayload.order;
    canteenName = typedPayload.canteen_name || canteenName;
    canteenLocation = typedPayload.canteen_location || '';
    campusLabel = typedPayload.campus_label || '';
  }

  const orderId = String(orderRow.id);
  const orderNumber = String(orderRow.order_number);
  const pickupToken = String(orderRow.pickup_token);
  const amountPaise = Number(orderRow.total_paise);
  const canteenId = String(orderRow.canteen_id);

  // Check existing payment attempts to prevent double orders / double charges
  const { data: attempts } = await adminClient
    .from('payment_attempts')
    .select('*')
    .eq('order_id', orderId)
    .order('attempt_number', { ascending: false });

  const latestAttempts = attempts ?? [];
  const capturedAttempt = latestAttempts.find((a) => a.status === 'CAPTURED');
  if (capturedAttempt) {
    return Response.json(
      {
        ok: true,
        alreadyCaptured: true,
        orderId,
        orderNumber,
        pickupToken,
        amountPaise,
        currency: 'INR',
        attemptId: capturedAttempt.id,
        razorpayOrderId: capturedAttempt.razorpay_order_id,
        razorpayKeyId: gatewayConfig.keyId,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  const authorizedAttempt = latestAttempts.find((a) => a.status === 'AUTHORIZED');
  if (authorizedAttempt) {
    return Response.json(
      {
        ok: true,
        alreadyAuthorized: true,
        orderId,
        orderNumber,
        pickupToken,
        amountPaise,
        currency: 'INR',
        attemptId: authorizedAttempt.id,
        razorpayOrderId: authorizedAttempt.razorpay_order_id,
        razorpayKeyId: gatewayConfig.keyId,
      },
      { status: 202, headers: CORS_HEADERS }
    );
  }

  const pendingAttempt = latestAttempts.find((a) => a.status === 'PENDING');
  if (pendingAttempt && !body.forceNewAttempt && Number(pendingAttempt.amount_paise) === amountPaise) {
    return Response.json(
      {
        ok: true,
        reusedAttempt: true,
        orderId,
        orderNumber,
        pickupToken,
        amountPaise,
        currency: 'INR',
        attemptId: pendingAttempt.id,
        razorpayOrderId: pendingAttempt.razorpay_order_id,
        razorpayKeyId: gatewayConfig.keyId,
        canteenName,
        canteenLocation,
        campusLabel,
        prefill: {
          name: String(orderRow.customer_display_name || 'QuickBite Student'),
          email: user.email || '',
        },
      },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  if (pendingAttempt && body.forceNewAttempt) {
    await adminClient.rpc('record_razorpay_payment_state', {
      p_order_id: orderId,
      p_razorpay_order_id: pendingAttempt.razorpay_order_id,
      p_target_payment_status: 'FAILED',
      p_verified_via: 'STATUS_API',
      p_failure_code: 'RETRY_SUPERSEDED',
      p_failure_reason: 'Superseded by a new payment attempt.',
    });
  }

  const nextAttemptNumber =
    latestAttempts.length > 0 ? Number(latestAttempts[0].attempt_number) + 1 : 1;

  // Create authoritative Razorpay Order using DB-calculated integer paise only
  const rzpResult = await razorpayApiRequest<RazorpayOrderApiResponse>(
    gatewayConfig,
    'POST',
    '/orders',
    {
      amount: amountPaise,
      currency: 'INR',
      receipt: orderNumber,
      notes: {
        quickbite_order_id: orderId,
        order_number: orderNumber,
        canteen_id: canteenId,
        student_id: user.id,
        attempt_number: String(nextAttemptNumber),
      },
    }
  );

  if (!rzpResult.ok) {
    return jsonError(502, rzpResult.message, 'RAZORPAY_ORDER_CREATE_FAILED');
  }

  const rzpOrder = rzpResult.data;

  const { data: insertedAttempt, error: attemptErr } = await adminClient
    .from('payment_attempts')
    .insert({
      order_id: orderId,
      student_id: user.id,
      canteen_id: canteenId,
      provider: 'RAZORPAY',
      attempt_number: nextAttemptNumber,
      amount_paise: amountPaise,
      currency: 'INR',
      status: 'PENDING',
      razorpay_order_id: rzpOrder.id,
    })
    .select('*')
    .single();

  if (attemptErr || !insertedAttempt) {
    return jsonError(
      500,
      attemptErr?.message || 'Failed to persist internal payment attempt.',
      'PAYMENT_ATTEMPT_SAVE_FAILED'
    );
  }

  await adminClient
    .from('orders')
    .update({ active_razorpay_order_id: rzpOrder.id })
    .eq('id', orderId);

  return Response.json(
    {
      ok: true,
      orderId,
      orderNumber,
      pickupToken,
      amountPaise,
      currency: 'INR',
      attemptId: insertedAttempt.id,
      razorpayOrderId: rzpOrder.id,
      razorpayKeyId: gatewayConfig.keyId,
      canteenName,
      canteenLocation,
      campusLabel,
      prefill: {
        name: String(orderRow.customer_display_name || 'QuickBite Student'),
        email: user.email || '',
      },
    },
    { status: 200, headers: CORS_HEADERS }
  );
});

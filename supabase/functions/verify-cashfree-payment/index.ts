import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  cashfreeApiRequest,
  type CashfreeOrderApiResponse,
  type CashfreePaymentApiResponse,
  cashfreeRupeesToPaise,
  CORS_HEADERS,
  getCashfreeGatewayConfig,
  jsonError,
} from '../_shared/cashfree.ts';

interface VerifyCashfreeBody {
  orderId?: string;
  cfOrderId?: string;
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
    return jsonError(500, 'Missing Supabase runtime configuration.', 'SERVER_MISCONFIGURED');
  }

  const gatewayConfig = getCashfreeGatewayConfig();
  if (!gatewayConfig) {
    return jsonError(
      503,
      'Online payment gateway credentials are not configured on Supabase.',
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

  let body: VerifyCashfreeBody;
  try {
    body = (await req.json()) as VerifyCashfreeBody;
  } catch {
    return jsonError(400, 'Invalid JSON request payload.', 'INVALID_JSON');
  }

  const orderId = body.orderId?.trim() ?? '';
  if (!orderId) {
    return jsonError(400, 'orderId is required.', 'INVALID_INPUT');
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: orderRow, error: orderErr } = await adminClient
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr || !orderRow) {
    return jsonError(404, 'Order not found.', 'ORDER_NOT_FOUND');
  }

  if (orderRow.student_id !== user.id) {
    return jsonError(403, 'You do not own this order.', 'FORBIDDEN');
  }

  let cfOrderId = body.cfOrderId?.trim() || orderRow.active_cf_order_id || '';

  const { data: attempts } = await adminClient
    .from('payment_attempts')
    .select('*')
    .eq('order_id', orderId)
    .eq('provider', 'CASHFREE')
    .order('attempt_number', { ascending: false });

  const attemptRow = cfOrderId
    ? attempts?.find((a) => a.cf_order_id === cfOrderId) ?? attempts?.[0]
    : attempts?.[0];

  if (!attemptRow || !attemptRow.cf_order_id) {
    return jsonError(
      404,
      'Matching Cashfree payment attempt not found.',
      'PAYMENT_ATTEMPT_NOT_FOUND'
    );
  }

  cfOrderId = attemptRow.cf_order_id;

  // MANDATORY SERVER-SIDE VERIFICATION: Confirm order_status === "PAID" via Cashfree Get Order + Get Payments
  const orderRes = await cashfreeApiRequest<CashfreeOrderApiResponse>(
    gatewayConfig,
    'GET',
    `/orders/${encodeURIComponent(cfOrderId)}`
  );

  if (!orderRes.ok) {
    return jsonError(
      502,
      orderRes.message || 'Could not confirm order status with Cashfree gateway.',
      'CASHFREE_ORDER_FETCH_FAILED'
    );
  }

  const paymentsRes = await cashfreeApiRequest<CashfreePaymentApiResponse[]>(
    gatewayConfig,
    'GET',
    `/orders/${encodeURIComponent(cfOrderId)}/payments`
  );

  if (!paymentsRes.ok) {
    return jsonError(
      502,
      paymentsRes.message || 'Could not fetch payment details from Cashfree gateway.',
      'CASHFREE_PAYMENTS_FETCH_FAILED'
    );
  }

  const paymentsList = Array.isArray(paymentsRes.data) ? paymentsRes.data : [];
  const successPayment = paymentsList.find(
    (p) =>
      String(p.payment_status).toUpperCase() === 'SUCCESS' &&
      String(p.payment_currency || 'INR').toUpperCase() === 'INR' &&
      cashfreeRupeesToPaise(p.payment_amount) === Number(orderRow.total_paise)
  );

  const remoteOrderStatus = String(orderRes.data.order_status ?? '').toUpperCase();
  const remoteOrderAmountPaise = cashfreeRupeesToPaise(orderRes.data.order_amount);

  if (remoteOrderStatus === 'PAID' && successPayment?.cf_payment_id) {
    if (remoteOrderAmountPaise !== Number(orderRow.total_paise)) {
      return jsonError(
        409,
        'Paid amount returned by Cashfree does not match QuickBite server total.',
        'AMOUNT_MISMATCH'
      );
    }

    const cfPaymentId = String(successPayment.cf_payment_id);
    const { data: finalized, error: finalizeErr } = await adminClient.rpc(
      'finalize_cashfree_payment_capture',
      {
        p_order_id: orderId,
        p_cf_order_id: cfOrderId,
        p_cf_payment_id: cfPaymentId,
        p_amount_paise: Number(orderRow.total_paise),
        p_verified_via: 'STATUS_API',
        p_payment_method_detail: successPayment.payment_group ?? null,
      }
    );

    if (finalizeErr || !finalized) {
      return jsonError(
        500,
        finalizeErr?.message ?? 'Could not finalize verified Cashfree payment.',
        'FINALIZE_CAPTURE_FAILED'
      );
    }

    const finalizedObj = finalized as { order?: Record<string, unknown> };
    return Response.json(
      {
        ok: true,
        captured: true,
        paymentStatus: 'CAPTURED',
        orderStatus: 'PLACED',
        order: finalizedObj.order ?? orderRow,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  const latestPayment = paymentsList[0];
  const latestPayStatus = String(latestPayment?.payment_status ?? '').toUpperCase();

  if (
    latestPayStatus === 'FAILED' ||
    latestPayStatus === 'USER_DROPPED' ||
    latestPayStatus === 'CANCELLED' ||
    latestPayStatus === 'VOID' ||
    remoteOrderStatus === 'EXPIRED' ||
    remoteOrderStatus === 'TERMINATED'
  ) {
    await adminClient.rpc('record_cashfree_payment_state', {
      p_order_id: orderId,
      p_cf_order_id: cfOrderId,
      p_target_payment_status: 'FAILED',
      p_cf_payment_id: latestPayment?.cf_payment_id
        ? String(latestPayment.cf_payment_id)
        : null,
      p_verified_via: 'STATUS_API',
      p_failure_code:
        latestPayment?.error_details?.error_code ||
        latestPayStatus ||
        remoteOrderStatus,
      p_failure_reason:
        latestPayment?.error_details?.error_description ||
        latestPayment?.payment_message ||
        'Payment was not completed.',
      p_payment_method_detail: latestPayment?.payment_group ?? null,
    });

    return Response.json(
      {
        ok: true,
        captured: false,
        paymentStatus: 'FAILED',
        orderStatus: orderRow.status,
        order: orderRow,
        message:
          latestPayment?.error_details?.error_description ||
          'Cashfree payment was not completed. Your order was not sent to the kitchen.',
      },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  return Response.json(
    {
      ok: true,
      captured: false,
      paymentStatus: orderRow.payment_status,
      orderStatus: orderRow.status,
      order: orderRow,
      message: 'Payment is still awaiting confirmation from Cashfree.',
    },
    { status: 200, headers: CORS_HEADERS }
  );
});

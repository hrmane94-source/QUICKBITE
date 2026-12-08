import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  CORS_HEADERS,
  getRazorpayGatewayConfig,
  jsonError,
  razorpayApiRequest,
  verifyRazorpayCheckoutSignature,
  type RazorpayPaymentApiResponse,
} from '../_shared/razorpay.ts';

interface VerifyPaymentBody {
  orderId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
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

  const gatewayConfig = getRazorpayGatewayConfig();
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

  let body: VerifyPaymentBody;
  try {
    body = (await req.json()) as VerifyPaymentBody;
  } catch {
    return jsonError(400, 'Invalid JSON request payload.', 'INVALID_JSON');
  }

  const orderId = body.orderId?.trim() ?? '';
  const razorpayOrderId = body.razorpayOrderId?.trim() ?? '';
  const razorpayPaymentId = body.razorpayPaymentId?.trim() ?? '';
  const razorpaySignature = body.razorpaySignature?.trim() ?? '';

  if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return jsonError(
      400,
      'orderId, razorpayOrderId, razorpayPaymentId, and razorpaySignature are required.',
      'INVALID_INPUT'
    );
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

  const { data: attemptRow, error: attemptErr } = await adminClient
    .from('payment_attempts')
    .select('*')
    .eq('order_id', orderId)
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (attemptErr || !attemptRow) {
    return jsonError(
      404,
      'Matching internal payment attempt not found.',
      'PAYMENT_ATTEMPT_NOT_FOUND'
    );
  }

  const isSignatureValid = await verifyRazorpayCheckoutSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    keySecret: gatewayConfig.keySecret,
  });

  if (!isSignatureValid) {
    await adminClient.from('audit_logs').insert({
      actor_id: user.id,
      actor_role: 'student',
      action: 'RAZORPAY_INVALID_SIGNATURE',
      entity_type: 'order',
      entity_id: orderId,
      metadata: {
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
      },
    });
    return jsonError(400, 'Payment signature verification failed.', 'INVALID_SIGNATURE');
  }

  // Never trust client callback alone: fetch authoritative payment state from Razorpay REST API
  const paymentRes = await razorpayApiRequest<RazorpayPaymentApiResponse>(
    gatewayConfig,
    'GET',
    `/payments/${encodeURIComponent(razorpayPaymentId)}`
  );

  if (!paymentRes.ok) {
    return jsonError(502, paymentRes.message, 'RAZORPAY_FETCH_FAILED');
  }

  let rzpPayment = paymentRes.data;

  if (rzpPayment.order_id !== razorpayOrderId) {
    return jsonError(400, 'Payment does not belong to the expected Razorpay order.', 'ORDER_MISMATCH');
  }

  if (rzpPayment.currency !== 'INR' || Number(rzpPayment.amount) !== Number(orderRow.total_paise)) {
    return jsonError(
      400,
      'Verified payment amount does not match authoritative order total.',
      'AMOUNT_MISMATCH'
    );
  }

  // If payment is authorized (not yet auto-captured), explicitly capture via Razorpay API
  if (rzpPayment.status === 'authorized') {
    const captureRes = await razorpayApiRequest<RazorpayPaymentApiResponse>(
      gatewayConfig,
      'POST',
      `/payments/${encodeURIComponent(razorpayPaymentId)}/capture`,
      { amount: orderRow.total_paise, currency: 'INR' }
    );
    if (captureRes.ok) {
      rzpPayment = captureRes.data;
    } else {
      await adminClient.rpc('record_razorpay_payment_state', {
        p_order_id: orderId,
        p_razorpay_order_id: razorpayOrderId,
        p_target_payment_status: 'AUTHORIZED',
        p_razorpay_payment_id: razorpayPaymentId,
        p_verified_via: 'CLIENT_SIGNATURE',
        p_payment_method_detail: rzpPayment.method ?? null,
      });

      return Response.json(
        {
          ok: true,
          captured: false,
          paymentStatus: 'AUTHORIZED',
          orderStatus: orderRow.status,
          order: orderRow,
          message:
            'Payment is authorized and awaiting final bank capture. Your order will confirm automatically once captured.',
        },
        { status: 202, headers: CORS_HEADERS }
      );
    }
  }

  if (rzpPayment.status === 'failed') {
    await adminClient.rpc('record_razorpay_payment_state', {
      p_order_id: orderId,
      p_razorpay_order_id: razorpayOrderId,
      p_target_payment_status: 'FAILED',
      p_razorpay_payment_id: razorpayPaymentId,
      p_verified_via: 'CLIENT_SIGNATURE',
      p_failure_code: rzpPayment.error_code ?? 'PAYMENT_FAILED',
      p_failure_reason: rzpPayment.error_description ?? 'Payment failed at gateway.',
      p_payment_method_detail: rzpPayment.method ?? null,
    });
    return jsonError(
      402,
      rzpPayment.error_description || 'Payment was declined by the payment provider.',
      'PAYMENT_FAILED'
    );
  }

  if (rzpPayment.status !== 'captured') {
    return jsonError(
      409,
      `Payment is currently in status "${rzpPayment.status}" and not yet captured.`,
      'PAYMENT_NOT_CAPTURED'
    );
  }

  const { data: finalized, error: finalizeErr } = await adminClient.rpc(
    'finalize_razorpay_payment_capture',
    {
      p_order_id: orderId,
      p_razorpay_order_id: razorpayOrderId,
      p_razorpay_payment_id: razorpayPaymentId,
      p_amount_paise: Number(rzpPayment.amount),
      p_verified_via: 'CLIENT_SIGNATURE',
      p_razorpay_signature: razorpaySignature,
      p_payment_method_detail: rzpPayment.method ?? null,
    }
  );

  if (finalizeErr || !finalized) {
    return jsonError(
      500,
      finalizeErr?.message || 'Could not finalize verified payment capture.',
      'FINALIZE_FAILED'
    );
  }

  const finalizedData = finalized as {
    order: Record<string, unknown>;
    payment_attempt: Record<string, unknown>;
    promoted: boolean;
  };

  return Response.json(
    {
      ok: true,
      captured: true,
      paymentStatus: 'CAPTURED',
      orderStatus: finalizedData.order.status,
      order: finalizedData.order,
      paymentAttempt: finalizedData.payment_attempt,
    },
    { status: 200, headers: CORS_HEADERS }
  );
});

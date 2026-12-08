import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  CORS_HEADERS,
  getRazorpayGatewayConfig,
  jsonError,
  razorpayApiRequest,
  type RazorpayPaymentApiResponse,
} from '../_shared/razorpay.ts';

interface GetPaymentStatusBody {
  orderId?: string;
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

  let body: GetPaymentStatusBody;
  try {
    body = (await req.json()) as GetPaymentStatusBody;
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
    .select('*, order_items(*)')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr || !orderRow) {
    return jsonError(404, 'Order not found.', 'ORDER_NOT_FOUND');
  }

  const { data: staffMatch } = await adminClient
    .from('canteen_staff')
    .select('id')
    .eq('canteen_id', orderRow.canteen_id)
    .eq('user_id', user.id)
    .eq('is_active', true)
    .maybeSingle();

  const { data: profileRow } = await adminClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const isOwnerOrStaff =
    orderRow.student_id === user.id ||
    Boolean(staffMatch) ||
    profileRow?.role === 'platform_admin';

  if (!isOwnerOrStaff) {
    return jsonError(403, 'Unauthorized to inspect payment status for this order.', 'FORBIDDEN');
  }

  const { data: attempts } = await adminClient
    .from('payment_attempts')
    .select('*')
    .eq('order_id', orderId)
    .order('attempt_number', { ascending: false });

  let latestAttempt = attempts?.[0] ?? null;
  let updatedOrder: Record<string, unknown> = orderRow;
  let reconciled = false;

  const gatewayConfig = getRazorpayGatewayConfig();

  // Reconcile pending online checkout directly against Razorpay Orders/Payments API on app reopen
  if (
    gatewayConfig &&
    orderRow.payment_method === 'RAZORPAY' &&
    orderRow.status === 'PAYMENT_PENDING' &&
    latestAttempt?.razorpay_order_id &&
    latestAttempt.status !== 'CAPTURED'
  ) {
    const rzpPaymentsRes = await razorpayApiRequest<{
      items?: RazorpayPaymentApiResponse[];
    }>(
      gatewayConfig,
      'GET',
      `/orders/${encodeURIComponent(latestAttempt.razorpay_order_id)}/payments`
    );

    if (rzpPaymentsRes.ok && Array.isArray(rzpPaymentsRes.data.items)) {
      const items = rzpPaymentsRes.data.items;
      const capturedPayment = items.find(
        (p) =>
          p.status === 'captured' &&
          p.currency === 'INR' &&
          Number(p.amount) === Number(orderRow.total_paise)
      );

      if (capturedPayment) {
        const { data: finalized } = await adminClient.rpc(
          'finalize_razorpay_payment_capture',
          {
            p_order_id: orderId,
            p_razorpay_order_id: latestAttempt.razorpay_order_id,
            p_razorpay_payment_id: capturedPayment.id,
            p_amount_paise: Number(capturedPayment.amount),
            p_verified_via: 'STATUS_API',
            p_payment_method_detail: capturedPayment.method ?? null,
          }
        );
        if (finalized) {
          const fin = finalized as {
            order: Record<string, unknown>;
            payment_attempt: Record<string, unknown>;
          };
          updatedOrder = { ...orderRow, ...fin.order };
          latestAttempt = fin.payment_attempt;
          reconciled = true;
        }
      } else {
        const authorizedPayment = items.find((p) => p.status === 'authorized');
        const failedPayment = !authorizedPayment
          ? items.find((p) => p.status === 'failed')
          : undefined;

        if (authorizedPayment) {
          await adminClient.rpc('record_razorpay_payment_state', {
            p_order_id: orderId,
            p_razorpay_order_id: latestAttempt.razorpay_order_id,
            p_target_payment_status: 'AUTHORIZED',
            p_razorpay_payment_id: authorizedPayment.id,
            p_verified_via: 'STATUS_API',
            p_payment_method_detail: authorizedPayment.method ?? null,
          });
          reconciled = true;
        } else if (failedPayment && latestAttempt.status === 'PENDING') {
          await adminClient.rpc('record_razorpay_payment_state', {
            p_order_id: orderId,
            p_razorpay_order_id: latestAttempt.razorpay_order_id,
            p_target_payment_status: 'FAILED',
            p_razorpay_payment_id: failedPayment.id,
            p_verified_via: 'STATUS_API',
            p_failure_code: failedPayment.error_code ?? 'PAYMENT_FAILED',
            p_failure_reason:
              failedPayment.error_description ?? 'Payment failed at gateway.',
            p_payment_method_detail: failedPayment.method ?? null,
          });
          reconciled = true;
        }

        if (reconciled) {
          const { data: refreshedOrder } = await adminClient
            .from('orders')
            .select('*, order_items(*)')
            .eq('id', orderId)
            .maybeSingle();
          const { data: refreshedAttempts } = await adminClient
            .from('payment_attempts')
            .select('*')
            .eq('order_id', orderId)
            .order('attempt_number', { ascending: false })
            .limit(1);
          if (refreshedOrder) updatedOrder = refreshedOrder;
          if (refreshedAttempts?.[0]) latestAttempt = refreshedAttempts[0];
        }
      }
    }
  }

  return Response.json(
    {
      ok: true,
      gatewayConfigured: Boolean(gatewayConfig),
      reconciled,
      order: updatedOrder,
      paymentAttempt: latestAttempt,
    },
    { status: 200, headers: CORS_HEADERS }
  );
});

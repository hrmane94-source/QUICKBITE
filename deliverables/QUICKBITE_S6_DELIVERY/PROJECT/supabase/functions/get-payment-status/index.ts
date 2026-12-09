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

  const gatewayConfig = getCashfreeGatewayConfig();

  // Reconcile pending online checkout directly against Cashfree Orders & Payments API on app reopen
  if (
    gatewayConfig &&
    orderRow.payment_method === 'CASHFREE' &&
    orderRow.status === 'PAYMENT_PENDING' &&
    latestAttempt?.cf_order_id &&
    latestAttempt.status !== 'CAPTURED'
  ) {
    const cfOrderId = String(latestAttempt.cf_order_id);
    const cfOrderRes = await cashfreeApiRequest<CashfreeOrderApiResponse>(
      gatewayConfig,
      'GET',
      `/orders/${encodeURIComponent(cfOrderId)}`
    );

    const cfPaymentsRes = await cashfreeApiRequest<CashfreePaymentApiResponse[]>(
      gatewayConfig,
      'GET',
      `/orders/${encodeURIComponent(cfOrderId)}/payments`
    );

    if (
      cfOrderRes.ok &&
      cfPaymentsRes.ok &&
      Array.isArray(cfPaymentsRes.data)
    ) {
      const successPayment = cfPaymentsRes.data.find(
        (p) =>
          String(p.payment_status).toUpperCase() === 'SUCCESS' &&
          String(p.payment_currency || 'INR').toUpperCase() === 'INR' &&
          cashfreeRupeesToPaise(p.payment_amount) === Number(orderRow.total_paise)
      );

      if (
        String(cfOrderRes.data.order_status).toUpperCase() === 'PAID' &&
        successPayment?.cf_payment_id
      ) {
        const { data: finalized } = await adminClient.rpc(
          'finalize_cashfree_payment_capture',
          {
            p_order_id: orderId,
            p_cf_order_id: cfOrderId,
            p_cf_payment_id: String(successPayment.cf_payment_id),
            p_amount_paise: Number(orderRow.total_paise),
            p_verified_via: 'STATUS_API',
            p_payment_method_detail: successPayment.payment_group ?? null,
          }
        );

        if (finalized) {
          reconciled = true;
          const payload = finalized as {
            order?: Record<string, unknown>;
            payment_attempt?: Record<string, unknown>;
          };
          if (payload.order) {
            updatedOrder = {
              ...payload.order,
              order_items: orderRow.order_items ?? [],
            };
          }
          if (payload.payment_attempt) {
            latestAttempt = payload.payment_attempt;
          }
        }
      }
    }
  }

  return Response.json(
    {
      ok: true,
      gatewayConfigured: Boolean(gatewayConfig),
      environment: gatewayConfig?.environment ?? 'sandbox',
      reconciled,
      order: updatedOrder,
      paymentAttempt: latestAttempt,
    },
    { status: 200, headers: CORS_HEADERS }
  );
});

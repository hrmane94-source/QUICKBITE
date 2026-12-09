import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  cashfreeRupeesToPaise,
  CORS_HEADERS,
  jsonError,
  sha256Hex,
  verifyCashfreeWebhookSignature,
} from '../_shared/cashfree.ts';

interface CashfreeWebhookPayload {
  type?: string;
  event_time?: string;
  data?: {
    order?: {
      order_id?: string;
      order_amount?: number;
      order_currency?: string;
      order_tags?: Record<string, string>;
    };
    payment?: {
      cf_payment_id?: string | number;
      payment_status?: string;
      payment_amount?: number;
      payment_currency?: string;
      payment_group?: string;
      payment_message?: string;
    };
    error_details?: {
      error_code?: string;
      error_description?: string;
    } | null;
    refund?: {
      cf_refund_id?: string | number;
      refund_status?: string;
      refund_amount?: number;
    };
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonError(405, 'Method not allowed', 'METHOD_NOT_ALLOWED');
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const secretKey = Deno.env.get('CASHFREE_SECRET_KEY')?.trim() ?? '';

  if (!supabaseUrl || !serviceRoleKey || !secretKey) {
    return jsonError(500, 'Cashfree webhook secret or Supabase service role is not configured.', 'SERVER_MISCONFIGURED');
  }

  // Exact raw body string BEFORE JSON.parse (required for Cashfree HMAC-SHA256)
  const rawBody = await req.text();
  const signature = req.headers.get('x-webhook-signature') ?? '';
  const timestamp = req.headers.get('x-webhook-timestamp') ?? '';

  const isValidSignature = await verifyCashfreeWebhookSignature({
    timestamp,
    rawBody,
    signature,
    secretKey,
  });

  if (!isValidSignature) {
    return jsonError(401, 'Invalid Cashfree webhook signature.', 'INVALID_WEBHOOK_SIGNATURE');
  }

  let payload: CashfreeWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as CashfreeWebhookPayload;
  } catch {
    return jsonError(400, 'Malformed webhook JSON payload.', 'INVALID_JSON');
  }

  const eventType = payload.type?.trim() ?? 'UNKNOWN_EVENT';
  const cfOrderId = payload.data?.order?.order_id?.trim() ?? '';
  const cfPaymentId = payload.data?.payment?.cf_payment_id
    ? String(payload.data.payment.cf_payment_id)
    : '';
  const payloadHash = await sha256Hex(rawBody);
  const eventId = cfPaymentId
    ? `cf:${eventType}:${cfPaymentId}`
    : cfOrderId
      ? `cf:${eventType}:${cfOrderId}:${timestamp}`
      : `cf:${eventType}:${payloadHash}`;

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let orderId: string | null =
    payload.data?.order?.order_tags?.quickbite_order_id ?? null;

  if (!orderId && cfOrderId) {
    const { data: attemptMatch } = await adminClient
      .from('payment_attempts')
      .select('order_id')
      .eq('cf_order_id', cfOrderId)
      .maybeSingle();
    orderId = attemptMatch?.order_id ?? null;
  }

  const { error: insertEventErr } = await adminClient
    .from('payment_webhook_events')
    .insert({
      provider: 'CASHFREE',
      event_id: eventId,
      event_type: eventType,
      cf_order_id: cfOrderId || null,
      cf_payment_id: cfPaymentId || null,
      order_id: orderId,
      payload_hash: payloadHash,
      payload: payload as Record<string, unknown>,
      processing_status: 'RECEIVED',
    });

  if (insertEventErr) {
    if (insertEventErr.code === '23505') {
      return Response.json(
        { ok: true, duplicate: true, eventId },
        { status: 200, headers: CORS_HEADERS }
      );
    }
    return jsonError(500, 'Failed to persist Cashfree webhook audit record.', 'WEBHOOK_LOG_FAILED');
  }

  let processingStatus:
    | 'PROCESSED'
    | 'IGNORED_DUPLICATE'
    | 'IGNORED_OUT_OF_ORDER'
    | 'ERROR' = 'PROCESSED';
  let processingNote = '';

  if (!orderId || !cfOrderId) {
    processingStatus = 'IGNORED_OUT_OF_ORDER';
    processingNote = 'No matching QuickBite order found for Cashfree webhook.';
  } else if (eventType === 'PAYMENT_SUCCESS_WEBHOOK') {
    const paidAmountPaise = cashfreeRupeesToPaise(
      payload.data?.payment?.payment_amount ?? payload.data?.order?.order_amount
    );
    const currency = String(
      payload.data?.payment?.payment_currency ?? payload.data?.order?.order_currency ?? ''
    ).toUpperCase();

    if (!cfPaymentId || currency !== 'INR' || paidAmountPaise <= 0) {
      processingStatus = 'ERROR';
      processingNote = 'Missing cf_payment_id, invalid currency, or non-positive payment amount.';
    } else {
      const { error: capErr } = await adminClient.rpc('finalize_cashfree_payment_capture', {
        p_order_id: orderId,
        p_cf_order_id: cfOrderId,
        p_cf_payment_id: cfPaymentId,
        p_amount_paise: paidAmountPaise,
        p_verified_via: 'WEBHOOK',
        p_payment_method_detail: payload.data?.payment?.payment_group ?? null,
      });

      if (capErr) {
        processingStatus = 'ERROR';
        processingNote = capErr.message;
      } else {
        processingNote = 'Verified Cashfree capture applied.';
      }
    }
  } else if (
    eventType === 'PAYMENT_FAILED_WEBHOOK' ||
    eventType === 'PAYMENT_USER_DROPPED_WEBHOOK'
  ) {
    const { data: stateRes, error: stateErr } = await adminClient.rpc(
      'record_cashfree_payment_state',
      {
        p_order_id: orderId,
        p_cf_order_id: cfOrderId,
        p_target_payment_status: 'FAILED',
        p_cf_payment_id: cfPaymentId || null,
        p_verified_via: 'WEBHOOK',
        p_failure_code: payload.data?.error_details?.error_code ?? eventType,
        p_failure_reason:
          payload.data?.error_details?.error_description ??
          payload.data?.payment?.payment_message ??
          eventType,
        p_payment_method_detail: payload.data?.payment?.payment_group ?? null,
      }
    );

    if (stateErr) {
      processingStatus = 'ERROR';
      processingNote = stateErr.message;
    } else if ((stateRes as { applied?: boolean })?.applied === false) {
      processingStatus = 'IGNORED_OUT_OF_ORDER';
      processingNote = 'Order already captured/settled; late drop/failure ignored safely.';
    }
  } else if (eventType === 'REFUND_STATUS_WEBHOOK') {
    const refundStatus = String(payload.data?.refund?.refund_status ?? '').toUpperCase();
    if (refundStatus === 'SUCCESS') {
      const { data: refRes, error: refErr } = await adminClient.rpc(
        'record_cashfree_payment_state',
        {
          p_order_id: orderId,
          p_cf_order_id: cfOrderId,
          p_target_payment_status: 'REFUNDED',
          p_cf_payment_id: cfPaymentId || null,
          p_verified_via: 'WEBHOOK',
          p_failure_code: null,
          p_failure_reason: null,
          p_payment_method_detail: payload.data?.payment?.payment_group ?? null,
        }
      );

      if (refErr) {
        processingStatus = 'ERROR';
        processingNote = refErr.message;
      } else if ((refRes as { applied?: boolean })?.applied === false) {
        processingStatus = 'IGNORED_OUT_OF_ORDER';
        processingNote = 'Refund ignored (order attempt not in captured/authorized state).';
      }
    } else {
      processingStatus = 'IGNORED_OUT_OF_ORDER';
      processingNote = `Refund event status ${refundStatus || 'PENDING'} not final yet.`;
    }
  } else {
    processingStatus = 'IGNORED_OUT_OF_ORDER';
    processingNote = `Unhandled Cashfree webhook event ${eventType}.`;
  }

  await adminClient
    .from('payment_webhook_events')
    .update({
      processing_status: processingStatus,
      processing_note: processingNote || null,
      processed_at: new Date().toISOString(),
    })
    .eq('event_id', eventId);

  if (processingStatus === 'ERROR') {
    return jsonError(500, processingNote || 'Cashfree webhook processing error.', 'WEBHOOK_PROCESSING_FAILED');
  }

  return Response.json(
    { ok: true, eventId, status: processingStatus, note: processingNote },
    { status: 200, headers: CORS_HEADERS }
  );
});

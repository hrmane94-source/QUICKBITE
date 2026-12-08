import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  CORS_HEADERS,
  getRazorpayWebhookConfig,
  jsonError,
  sha256Hex,
  verifyRazorpayWebhookSignature,
} from '../_shared/razorpay.ts';

interface WebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        method?: string;
        error_code?: string | null;
        error_description?: string | null;
      };
    };
    order?: {
      entity?: {
        id?: string;
        amount?: number;
        currency?: string;
        status?: string;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
      };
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

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonError(500, 'Missing Supabase runtime configuration.', 'SERVER_MISCONFIGURED');
  }

  const webhookConfig = getRazorpayWebhookConfig();
  if (!webhookConfig) {
    return jsonError(
      503,
      'RAZORPAY_WEBHOOK_SECRET is not configured on Supabase.',
      'GATEWAY_NOT_CONFIGURED'
    );
  }

  // Must read raw request body BEFORE JSON parsing to match Razorpay HMAC computation
  const rawBody = await req.text();
  const signatureHeader = req.headers.get('x-razorpay-signature')?.trim() ?? '';

  const isSignatureValid = await verifyRazorpayWebhookSignature({
    rawBody,
    headerSignature: signatureHeader,
    webhookSecret: webhookConfig.webhookSecret,
  });

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (!isSignatureValid) {
    await adminClient.from('audit_logs').insert({
      actor_id: null,
      actor_role: 'webhook',
      action: 'RAZORPAY_WEBHOOK_INVALID_SIGNATURE',
      entity_type: 'webhook',
      entity_id: req.headers.get('x-razorpay-event-id') || null,
      metadata: { has_signature: Boolean(signatureHeader) },
    });
    return jsonError(401, 'Invalid Razorpay webhook signature.', 'INVALID_SIGNATURE');
  }

  let parsed: WebhookPayload;
  try {
    parsed = JSON.parse(rawBody) as WebhookPayload;
  } catch {
    return jsonError(400, 'Malformed webhook JSON payload.', 'INVALID_JSON');
  }

  const eventType = parsed.event?.trim() || 'unknown';
  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const refundEntity = parsed.payload?.refund?.entity;

  const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id || null;
  const razorpayPaymentId = paymentEntity?.id || refundEntity?.payment_id || null;

  const payloadHash = await sha256Hex(rawBody);
  const eventId =
    req.headers.get('x-razorpay-event-id')?.trim() ||
    `${eventType}:${razorpayPaymentId || razorpayOrderId || payloadHash}`;

  // Insert webhook event idempotently
  const { data: insertedEvent, error: insertErr } = await adminClient
    .from('payment_webhook_events')
    .insert({
      provider: 'RAZORPAY',
      event_id: eventId,
      event_type: eventType,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      payload_hash: payloadHash,
      payload: parsed as Record<string, unknown>,
      processing_status: 'RECEIVED',
    })
    .select('id')
    .maybeSingle();

  if (insertErr) {
    // Unique constraint conflict on event_id => safe idempotent duplicate acknowledgment
    if (insertErr.code === '23505') {
      return Response.json(
        { ok: true, duplicate: true, eventId },
        { status: 200, headers: CORS_HEADERS }
      );
    }
    return jsonError(500, insertErr.message, 'WEBHOOK_LOG_FAILED');
  }

  const webhookRowId = insertedEvent?.id;
  const markEvent = async (
    processingStatus: 'PROCESSED' | 'IGNORED_DUPLICATE' | 'IGNORED_OUT_OF_ORDER' | 'ERROR',
    note: string,
    linkedOrderId?: string | null
  ) => {
    if (!webhookRowId) return;
    await adminClient
      .from('payment_webhook_events')
      .update({
        processing_status: processingStatus,
        processing_note: note,
        order_id: linkedOrderId ?? null,
        processed_at: new Date().toISOString(),
      })
      .eq('id', webhookRowId);
  };

  // Locate matching internal payment attempt
  let attemptQuery = adminClient.from('payment_attempts').select('*');
  if (razorpayOrderId) {
    attemptQuery = attemptQuery.eq('razorpay_order_id', razorpayOrderId);
  } else if (razorpayPaymentId) {
    attemptQuery = attemptQuery.eq('razorpay_payment_id', razorpayPaymentId);
  } else {
    await markEvent('IGNORED_OUT_OF_ORDER', 'Webhook payload had no Razorpay order or payment reference.');
    return Response.json({ ok: true, ignored: true }, { status: 200, headers: CORS_HEADERS });
  }

  const { data: attemptRow } = await attemptQuery.maybeSingle();
  if (!attemptRow) {
    await markEvent(
      'IGNORED_OUT_OF_ORDER',
      `No QuickBite payment_attempts row found for order=${razorpayOrderId} payment=${razorpayPaymentId}.`
    );
    return Response.json({ ok: true, ignored: true }, { status: 200, headers: CORS_HEADERS });
  }

  const orderId = String(attemptRow.order_id);
  const resolvedRzpOrderId = String(attemptRow.razorpay_order_id);

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    const amountPaise = Number(paymentEntity?.amount ?? orderEntity?.amount ?? 0);
    const currency = String(paymentEntity?.currency ?? orderEntity?.currency ?? 'INR');

    if (currency !== 'INR' || amountPaise !== Number(attemptRow.amount_paise)) {
      await markEvent(
        'ERROR',
        `Amount/currency mismatch: got ${amountPaise} ${currency}, expected ${attemptRow.amount_paise} INR.`,
        orderId
      );
      return jsonError(400, 'Webhook payment amount mismatch.', 'AMOUNT_MISMATCH');
    }

    const rzpPayId = razorpayPaymentId || `rzp_order_${resolvedRzpOrderId}`;
    const { error: finErr } = await adminClient.rpc('finalize_razorpay_payment_capture', {
      p_order_id: orderId,
      p_razorpay_order_id: resolvedRzpOrderId,
      p_razorpay_payment_id: rzpPayId,
      p_amount_paise: amountPaise,
      p_verified_via: 'WEBHOOK',
      p_payment_method_detail: paymentEntity?.method ?? null,
    });

    if (finErr) {
      await markEvent('ERROR', finErr.message, orderId);
      return jsonError(500, finErr.message, 'WEBHOOK_FINALIZE_ERROR');
    }

    await markEvent('PROCESSED', `Captured & finalized via ${eventType}.`, orderId);
    return Response.json({ ok: true, status: 'CAPTURED', orderId }, { status: 200, headers: CORS_HEADERS });
  }

  if (eventType === 'payment.authorized') {
    const { data: stateRes, error: stateErr } = await adminClient.rpc(
      'record_razorpay_payment_state',
      {
        p_order_id: orderId,
        p_razorpay_order_id: resolvedRzpOrderId,
        p_target_payment_status: 'AUTHORIZED',
        p_razorpay_payment_id: razorpayPaymentId,
        p_verified_via: 'WEBHOOK',
        p_payment_method_detail: paymentEntity?.method ?? null,
      }
    );
    if (stateErr) {
      await markEvent('ERROR', stateErr.message, orderId);
      return jsonError(500, stateErr.message, 'WEBHOOK_STATE_ERROR');
    }
    const applied = Boolean((stateRes as { applied?: boolean } | null)?.applied);
    await markEvent(
      applied ? 'PROCESSED' : 'IGNORED_OUT_OF_ORDER',
      applied ? 'Recorded AUTHORIZED.' : 'Ignored out-of-order payment.authorized.',
      orderId
    );
    return Response.json({ ok: true, applied, orderId }, { status: 200, headers: CORS_HEADERS });
  }

  if (eventType === 'payment.failed') {
    const { data: stateRes, error: stateErr } = await adminClient.rpc(
      'record_razorpay_payment_state',
      {
        p_order_id: orderId,
        p_razorpay_order_id: resolvedRzpOrderId,
        p_target_payment_status: 'FAILED',
        p_razorpay_payment_id: razorpayPaymentId,
        p_verified_via: 'WEBHOOK',
        p_failure_code: paymentEntity?.error_code ?? 'PAYMENT_FAILED',
        p_failure_reason:
          paymentEntity?.error_description ?? 'Payment failed at gateway.',
        p_payment_method_detail: paymentEntity?.method ?? null,
      }
    );
    if (stateErr) {
      await markEvent('ERROR', stateErr.message, orderId);
      return jsonError(500, stateErr.message, 'WEBHOOK_STATE_ERROR');
    }
    const applied = Boolean((stateRes as { applied?: boolean } | null)?.applied);
    await markEvent(
      applied ? 'PROCESSED' : 'IGNORED_OUT_OF_ORDER',
      applied ? 'Recorded FAILED.' : 'Ignored out-of-order payment.failed (already settled).',
      orderId
    );
    return Response.json({ ok: true, applied, orderId }, { status: 200, headers: CORS_HEADERS });
  }

  if (eventType === 'refund.processed') {
    const { data: stateRes, error: stateErr } = await adminClient.rpc(
      'record_razorpay_payment_state',
      {
        p_order_id: orderId,
        p_razorpay_order_id: resolvedRzpOrderId,
        p_target_payment_status: 'REFUNDED',
        p_razorpay_payment_id: razorpayPaymentId,
        p_verified_via: 'WEBHOOK',
      }
    );
    if (stateErr) {
      await markEvent('ERROR', stateErr.message, orderId);
      return jsonError(500, stateErr.message, 'WEBHOOK_REFUND_ERROR');
    }
    const applied = Boolean((stateRes as { applied?: boolean } | null)?.applied);
    await markEvent(
      applied ? 'PROCESSED' : 'IGNORED_OUT_OF_ORDER',
      applied ? 'Recorded REFUNDED.' : 'Ignored refund.processed (not captured/authorized).',
      orderId
    );
    return Response.json({ ok: true, applied, orderId }, { status: 200, headers: CORS_HEADERS });
  }

  await markEvent('PROCESSED', `Acknowledged unhandled event ${eventType}.`, orderId);
  return Response.json({ ok: true, eventType, orderId }, { status: 200, headers: CORS_HEADERS });
});

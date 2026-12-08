// =============================================================================
// Shared Razorpay Cryptography, REST Client, Verification & CORS Helpers
// Pure Web Standard APIs (Deno Edge Runtime + Node 24 test compatible)
// =============================================================================

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-razorpay-signature, x-razorpay-event-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export interface RazorpayGatewayConfig {
  readonly keyId: string;
  readonly keySecret: string;
}

export interface RazorpayWebhookConfig {
  readonly webhookSecret: string;
}

export function getRazorpayGatewayConfig(): RazorpayGatewayConfig | null {
  const keyId = Deno.env.get('RAZORPAY_KEY_ID')?.trim() ?? '';
  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET')?.trim() ?? '';
  if (!keyId || !keySecret) {
    return null;
  }
  return { keyId, keySecret };
}

export function getRazorpayWebhookConfig(): RazorpayWebhookConfig | null {
  const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET')?.trim() ?? '';
  if (!webhookSecret) {
    return null;
  }
  return { webhookSecret };
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(
  secret: string,
  payload: string
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return bytesToHex(new Uint8Array(sig));
}

export function constantTimeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  if (left.length !== right.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left[i] ^ right[i];
  }
  return diff === 0;
}

export async function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): Promise<boolean> {
  if (
    !params.razorpayOrderId ||
    !params.razorpayPaymentId ||
    !params.razorpaySignature ||
    !params.keySecret
  ) {
    return false;
  }
  const message = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expected = await hmacSha256Hex(params.keySecret, message);
  return constantTimeEqual(
    expected.toLowerCase(),
    params.razorpaySignature.trim().toLowerCase()
  );
}

export async function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  headerSignature: string;
  webhookSecret: string;
}): Promise<boolean> {
  if (!params.rawBody || !params.headerSignature || !params.webhookSecret) {
    return false;
  }
  const expected = await hmacSha256Hex(params.webhookSecret, params.rawBody);
  return constantTimeEqual(
    expected.toLowerCase(),
    params.headerSignature.trim().toLowerCase()
  );
}

export interface RazorpayOrderApiResponse {
  id: string;
  entity: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayPaymentApiResponse {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  status: string; // created | authorized | captured | refunded | failed
  order_id: string;
  method?: string;
  captured?: boolean;
  error_code?: string | null;
  error_description?: string | null;
}

export async function razorpayApiRequest<T>(
  config: RazorpayGatewayConfig,
  method: 'GET' | 'POST',
  path: string,
  body?: Record<string, unknown>
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const credentials = btoa(`${config.keyId}:${config.keySecret}`);
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }

  if (!response.ok) {
    const errObj = parsed.error as Record<string, unknown> | undefined;
    const msg =
      typeof errObj?.description === 'string'
        ? errObj.description
        : `Razorpay API returned HTTP ${response.status}`;
    return { ok: false, status: response.status, message: msg };
  }

  return { ok: true, data: parsed as unknown as T };
}

export function jsonError(
  status: number,
  error: string,
  code = 'REQUEST_ERROR'
): Response {
  return Response.json({ ok: false, code, error }, { status, headers: CORS_HEADERS });
}

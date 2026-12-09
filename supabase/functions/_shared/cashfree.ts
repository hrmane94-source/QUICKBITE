// =============================================================================
// Shared Cashfree Payments v2025-01-01 Crypto, REST Client, Verification & CORS Helpers
// Pure Web Standard APIs (Deno Edge Runtime + Node 24 Vitest compatible)
// =============================================================================

export type CashfreeEnv = 'sandbox' | 'production';

export const CASHFREE_API_VERSION = '2025-01-01';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-webhook-signature, x-webhook-timestamp, x-idempotency-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export interface CashfreeGatewayConfig {
  readonly appId: string;
  readonly secretKey: string;
  readonly environment: CashfreeEnv;
  readonly baseUrl: string;
}

export function resolveCashfreeBaseUrl(environment: CashfreeEnv): string {
  return environment === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';
}

export function normalizeCashfreeEnv(raw?: string | null): CashfreeEnv {
  return raw?.trim().toLowerCase() === 'production' ? 'production' : 'sandbox';
}

export function getCashfreeGatewayConfig(): CashfreeGatewayConfig | null {
  const appId = Deno.env.get('CASHFREE_APP_ID')?.trim() ?? '';
  const secretKey = Deno.env.get('CASHFREE_SECRET_KEY')?.trim() ?? '';
  if (!appId || !secretKey) {
    return null;
  }
  const environment = normalizeCashfreeEnv(Deno.env.get('CASHFREE_ENV'));
  return {
    appId,
    secretKey,
    environment,
    baseUrl: resolveCashfreeBaseUrl(environment),
  };
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Base64(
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
  return bytesToBase64(new Uint8Array(sig));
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

/**
 * Cashfree webhook signature verification specification:
 * signature = Base64(HMAC_SHA256(x_webhook_timestamp + rawBody, CASHFREE_SECRET_KEY))
 */
export async function verifyCashfreeWebhookSignature(params: {
  timestamp: string;
  rawBody: string;
  signature: string;
  secretKey: string;
}): Promise<boolean> {
  const ts = params.timestamp.trim();
  const sig = params.signature.trim();
  if (!ts || !sig || !params.secretKey) {
    return false;
  }
  const expected = await hmacSha256Base64(
    params.secretKey,
    `${ts}${params.rawBody}`
  );
  return constantTimeEqual(expected, sig);
}

/**
 * Formats integer INR paise into exact 2-decimal rupee number without floating precision drift.
 * E.g., 5000 -> 50.00 (serialized as number for Cashfree PG v2025-01-01 order_amount).
 */
export function paiseToCashfreeRupees(paise: number): number {
  const safe = Math.trunc(paise);
  if (!Number.isFinite(safe) || safe <= 0) {
    throw new Error('Order amount in paise must be a positive integer');
  }
  const whole = Math.floor(safe / 100);
  const frac = (safe % 100).toString().padStart(2, '0');
  return Number(`${whole}.${frac}`);
}

export function paiseToCashfreeRupeeString(paise: number): string {
  const safe = Math.trunc(paise);
  if (!Number.isFinite(safe) || safe <= 0) {
    throw new Error('Order amount in paise must be a positive integer');
  }
  const whole = Math.floor(safe / 100);
  const frac = (safe % 100).toString().padStart(2, '0');
  return `${whole}.${frac}`;
}

export function cashfreeRupeesToPaise(amount: number | string | undefined): number {
  const numeric = typeof amount === 'string' ? Number(amount) : Number(amount ?? 0);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.round(numeric * 100);
}

export interface CashfreeOrderApiResponse {
  cf_order_id?: string | number;
  order_id: string;
  entity?: string;
  order_currency?: string;
  order_amount?: number;
  order_status?: 'ACTIVE' | 'PAID' | 'EXPIRED' | 'TERMINATED' | 'TERMINATION_REQUESTED' | string;
  payment_session_id?: string;
  order_note?: string;
}

export interface CashfreePaymentApiResponse {
  cf_payment_id?: string | number;
  order_id?: string;
  entity?: string;
  payment_status?: 'SUCCESS' | 'NOT_ATTEMPTED' | 'FAILED' | 'USER_DROPPED' | 'VOID' | 'CANCELLED' | 'PENDING' | string;
  payment_amount?: number;
  payment_currency?: string;
  payment_group?: string;
  payment_message?: string;
  error_details?: {
    error_code?: string;
    error_description?: string;
    error_reason?: string;
    error_source?: string;
  } | null;
}

export async function cashfreeApiRequest<T>(
  config: CashfreeGatewayConfig,
  method: 'GET' | 'POST',
  path: string,
  body?: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Promise<
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly status: number; readonly message: string }
> {
  const headers: Record<string, string> = {
    'x-client-id': config.appId,
    'x-client-secret': config.secretKey,
    'x-api-version': CASHFREE_API_VERSION,
    'Content-Type': 'application/json',
    ...(extraHeaders ?? {}),
  };

  const response = await fetch(`${config.baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let parsed: Record<string, unknown> | unknown[] = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown> | unknown[];
    } catch {
      parsed = { raw: text };
    }
  }

  if (!response.ok) {
    const errObj =
      !Array.isArray(parsed) && parsed && typeof parsed === 'object' ? parsed : {};
    const message =
      (typeof errObj.message === 'string' && errObj.message) ||
      `Cashfree API rejected request (${response.status})`;
    return { ok: false, status: response.status, message };
  }

  return { ok: true, data: parsed as T };
}

export function jsonError(
  status: number,
  message: string,
  code: string
): Response {
  return Response.json({ ok: false, code, message }, { status, headers: CORS_HEADERS });
}

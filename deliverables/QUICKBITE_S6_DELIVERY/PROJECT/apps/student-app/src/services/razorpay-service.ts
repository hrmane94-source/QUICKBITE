import type {
  CreateRazorpayOrderInput,
  VerifyRazorpayPaymentInput,
} from '@quickbite/shared';
import { NativeModules, Platform } from 'react-native';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export interface CreateRazorpayOrderResult {
  readonly ok: true;
  readonly alreadyCaptured?: boolean;
  readonly alreadyAuthorized?: boolean;
  readonly reusedAttempt?: boolean;
  readonly orderId: string;
  readonly orderNumber: string;
  readonly pickupToken: string;
  readonly amountPaise: number;
  readonly currency: string;
  readonly attemptId: string;
  readonly razorpayOrderId: string;
  readonly razorpayKeyId: string;
  readonly canteenName?: string;
  readonly canteenLocation?: string;
  readonly campusLabel?: string;
  readonly prefill?: {
    readonly name?: string;
    readonly email?: string;
  };
}

export interface VerifyRazorpayPaymentResult {
  readonly ok: true;
  readonly captured: boolean;
  readonly paymentStatus: string;
  readonly orderStatus: string;
  readonly order: Record<string, unknown>;
  readonly message?: string;
}

export interface GetPaymentStatusResult {
  readonly ok: true;
  readonly gatewayConfigured: boolean;
  readonly reconciled: boolean;
  readonly order: Record<string, unknown>;
  readonly paymentAttempt: Record<string, unknown> | null;
}

export type EdgeServiceError = {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
};

async function invokeEdgeJson<T>(
  fnName: string,
  body: Record<string, unknown>
): Promise<T | EdgeServiceError> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      code: 'BACKEND_NOT_CONNECTED',
      message:
        'Supabase configuration is missing. Online payments require live backend connectivity.',
    };
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    return {
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Please sign in with your student account before checking out.',
    };
  }

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) {
    return {
      ok: false,
      code: 'SERVER_MISCONFIGURED',
      message: 'Supabase URL or anon key is missing from app configuration.',
    };
  }

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/${fnName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }

    if (!response.ok || parsed.ok === false) {
      return {
        ok: false,
        code:
          typeof parsed.code === 'string'
            ? parsed.code
            : `HTTP_${response.status}`,
        message:
          typeof parsed.error === 'string'
            ? parsed.error
            : typeof parsed.message === 'string'
              ? parsed.message
              : `Payment server returned HTTP ${response.status}`,
      };
    }

    return parsed as T;
  } catch (err) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message:
        err instanceof Error
          ? err.message
          : 'Network error while contacting payment service.',
    };
  }
}

export async function invokeCreateRazorpayOrder(
  input: CreateRazorpayOrderInput
): Promise<CreateRazorpayOrderResult | EdgeServiceError> {
  return invokeEdgeJson<CreateRazorpayOrderResult>(
    'create-razorpay-order',
    input as unknown as Record<string, unknown>
  );
}

export async function invokeVerifyRazorpayPayment(
  input: VerifyRazorpayPaymentInput
): Promise<VerifyRazorpayPaymentResult | EdgeServiceError> {
  return invokeEdgeJson<VerifyRazorpayPaymentResult>(
    'verify-razorpay-payment',
    input as unknown as Record<string, unknown>
  );
}

export async function invokeGetPaymentStatus(
  orderId: string
): Promise<GetPaymentStatusResult | EdgeServiceError> {
  return invokeEdgeJson<GetPaymentStatusResult>('get-payment-status', {
    orderId,
  });
}

export function isNativeRazorpayAvailable(): boolean {
  if (Platform.OS === 'web') {
    return false;
  }
  const hasNative =
    Boolean(NativeModules?.RNRazorpayCheckout) ||
    Boolean((globalThis as Record<string, unknown>).__turboModuleProxy) ||
    Boolean((globalThis as Record<string, unknown>).TurboModuleRegistry);
  return hasNative;
}

export type NativeCheckoutOutcome =
  | {
      readonly ok: true;
      readonly razorpayOrderId: string;
      readonly razorpayPaymentId: string;
      readonly razorpaySignature: string;
    }
  | {
      readonly ok: false;
      readonly cancelled: boolean;
      readonly sdkUnavailable?: boolean;
      readonly code?: string;
      readonly message: string;
    };

export async function openRazorpayNativeCheckout(params: {
  razorpayKeyId: string;
  razorpayOrderId: string;
  amountPaise: number;
  orderNumber: string;
  canteenName: string;
  prefill?: { name?: string; email?: string };
}): Promise<NativeCheckoutOutcome> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      cancelled: false,
      sdkUnavailable: true,
      code: 'WEB_UNSUPPORTED',
      message:
        'Native Razorpay Android checkout requires the QuickBite Android app build.',
    };
  }

  try {
    // Lazy require avoids crashing module initialization in non-native environments
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-razorpay') as {
      default?: {
        open: (opts: Record<string, unknown>) => Promise<{
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }>;
      };
    };

    const RazorpayCheckout = mod?.default;
    if (!RazorpayCheckout || typeof RazorpayCheckout.open !== 'function') {
      return {
        ok: false,
        cancelled: false,
        sdkUnavailable: true,
        code: 'SDK_UNAVAILABLE',
        message:
          'Razorpay native SDK is not linked in this binary. Please use the updated QuickBite Android APK.',
      };
    }

    const result = await RazorpayCheckout.open({
      key: params.razorpayKeyId,
      amount: params.amountPaise,
      currency: 'INR',
      order_id: params.razorpayOrderId,
      name: 'QuickBite',
      description: `${params.canteenName} • Order ${params.orderNumber}`,
      prefill: {
        name: params.prefill?.name ?? '',
        email: params.prefill?.email ?? '',
      },
      theme: {
        color: '#D92B24',
      },
      retry: {
        enabled: true,
        max_count: 2,
      },
    });

    if (
      !result?.razorpay_payment_id ||
      !result?.razorpay_order_id ||
      !result?.razorpay_signature
    ) {
      return {
        ok: false,
        cancelled: false,
        code: 'INCOMPLETE_RESPONSE',
        message: 'Razorpay returned an incomplete payment response.',
      };
    }

    return {
      ok: true,
      razorpayOrderId: result.razorpay_order_id,
      razorpayPaymentId: result.razorpay_payment_id,
      razorpaySignature: result.razorpay_signature,
    };
  } catch (err: unknown) {
    const raw = (err ?? {}) as {
      code?: number | string;
      description?: string;
      message?: string;
      error?: {
        code?: string;
        description?: string;
        reason?: string;
      };
    };

    const rawDesc =
      raw.error?.description ??
      raw.description ??
      raw.message ??
      'Payment checkout was interrupted.';
    const lowerDesc = rawDesc.toLowerCase();
    const numericCode =
      typeof raw.code === 'number' ? raw.code : Number(raw.code);

    const isCancelled =
      numericCode === 0 ||
      numericCode === 2 ||
      lowerDesc.includes('cancel') ||
      lowerDesc.includes('dismissed') ||
      lowerDesc.includes('closed by user');

    return {
      ok: false,
      cancelled: isCancelled,
      code: raw.error?.code ?? (raw.code != null ? String(raw.code) : undefined),
      message: isCancelled
        ? 'Payment cancelled before completion. No money was charged unless confirmed by your bank.'
        : rawDesc,
    };
  }
}

import type {
  CashfreeEnvironment,
  CreateCashfreeOrderInput,
  VerifyCashfreePaymentInput,
} from '@quickbite/shared';
import { CFEnvironment, CFSession } from 'cashfree-pg-api-contract';
import { NativeModules, Platform } from 'react-native';
import {
  type CFErrorResponse,
  CFPaymentGatewayService,
} from 'react-native-cashfree-pg-sdk';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export interface CreateCashfreeOrderResult {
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
  readonly order_id: string;
  readonly cf_order_id: string;
  readonly payment_session_id: string;
  readonly environment: CashfreeEnvironment;
  readonly canteenName?: string;
  readonly canteenLocation?: string;
  readonly campusLabel?: string;
}

export interface VerifyCashfreePaymentResult {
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
  readonly environment?: CashfreeEnvironment;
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

export async function invokeCreateCashfreeOrder(
  input: CreateCashfreeOrderInput
): Promise<CreateCashfreeOrderResult | EdgeServiceError> {
  return invokeEdgeJson<CreateCashfreeOrderResult>(
    'create-cashfree-order',
    input as unknown as Record<string, unknown>
  );
}

export async function invokeVerifyCashfreePayment(
  input: VerifyCashfreePaymentInput
): Promise<VerifyCashfreePaymentResult | EdgeServiceError> {
  return invokeEdgeJson<VerifyCashfreePaymentResult>(
    'verify-cashfree-payment',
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

export function isNativeCashfreeAvailable(): boolean {
  if (Platform.OS === 'web') {
    return false;
  }
  return Boolean(NativeModules?.CashfreePgApi);
}

export type NativeCheckoutOutcome =
  | {
      readonly ok: true;
      readonly cfOrderId: string;
    }
  | {
      readonly ok: false;
      readonly cancelled: boolean;
      readonly sdkUnavailable?: boolean;
      readonly code?: string;
      readonly message: string;
      readonly cfOrderId?: string;
    };

/**
 * Opens Cashfree Checkout SDK cleanly and registers CFPaymentGatewayService callback.
 * IMPORTANT: `onVerify` only signals the UI flow finished — callers MUST verify
 * `order_status === "PAID"` server-side via `verify-cashfree-payment`.
 */
export function startCashfreeNativeCheckout(params: {
  cfOrderId: string;
  paymentSessionId: string;
  environment: CashfreeEnvironment;
}): {
  promise: Promise<NativeCheckoutOutcome>;
  cleanup: () => void;
} {
  let settled = false;
  let resolvePromise!: (outcome: NativeCheckoutOutcome) => void;

  const cleanup = () => {
    try {
      if (isNativeCashfreeAvailable()) {
        CFPaymentGatewayService.removeCallback();
      }
    } catch {
      // Ignore cleanup errors if component already detached
    }
  };

  const finish = (outcome: NativeCheckoutOutcome) => {
    if (settled) return;
    settled = true;
    cleanup();
    resolvePromise(outcome);
  };

  const promise = new Promise<NativeCheckoutOutcome>((resolve) => {
    resolvePromise = resolve;

    if (Platform.OS === 'web') {
      finish({
        ok: false,
        cancelled: false,
        sdkUnavailable: true,
        code: 'WEB_UNSUPPORTED',
        message:
          'Native Cashfree Android checkout requires the QuickBite Android APK build.',
      });
      return;
    }

    if (!isNativeCashfreeAvailable()) {
      finish({
        ok: false,
        cancelled: false,
        sdkUnavailable: true,
        code: 'SDK_UNAVAILABLE',
        message:
          'Cashfree native SDK is not linked in this binary. Please use the updated QuickBite Android APK.',
      });
      return;
    }

    try {
      const cfEnv =
        params.environment === 'production'
          ? CFEnvironment.PRODUCTION
          : CFEnvironment.SANDBOX;
      const session = new CFSession(
        params.paymentSessionId,
        params.cfOrderId,
        cfEnv
      );

      cleanup();
      CFPaymentGatewayService.setCallback({
        onVerify(verifiedOrderId: string) {
          finish({
            ok: true,
            cfOrderId: verifiedOrderId || params.cfOrderId,
          });
        },
        onError(error: CFErrorResponse, errorOrderId: string) {
          const message =
            error?.getMessage?.() || 'Payment was cancelled or could not finish.';
          const code = error?.getCode?.() || undefined;
          const lower = message.toLowerCase();
          const lowerCode = (code ?? '').toLowerCase();
          const cancelled =
            lower.includes('cancel') ||
            lower.includes('abort') ||
            lower.includes('dismiss') ||
            lower.includes('user_dropped') ||
            lowerCode.includes('cancel') ||
            lowerCode.includes('action_cancelled');

          finish({
            ok: false,
            cancelled,
            code,
            cfOrderId: errorOrderId || params.cfOrderId,
            message: cancelled
              ? 'Payment cancelled before completion. Checking with QuickBite backend to confirm status.'
              : message,
          });
        },
      });

      CFPaymentGatewayService.doWebPayment(session);
    } catch (err) {
      finish({
        ok: false,
        cancelled: false,
        message:
          err instanceof Error
            ? err.message
            : 'Unable to open Cashfree checkout.',
      });
    }
  });

  return { promise, cleanup };
}

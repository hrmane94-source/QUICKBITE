import { describe, expect, it } from 'vitest';

import {
  canCancelOrder,
  canStaffAdvanceOrder,
  canTransitionOrderStatus,
  createCashfreeOrderInputSchema,
  formatPaiseToInr,
  isOrderVisibleInKitchenQueue,
  PAYMENT_STATUS_META,
  PILOT_ACTIVE_PAYMENT_METHODS,
  QUICKBITE_FLAME_PALETTE,
  QUICKBITE_SEMANTIC_PALETTE,
  SERVER_PAYMENT_STATUSES,
  verifyCashfreePaymentInputSchema,
} from '../index';
import {
  cashfreeRupeesToPaise,
  constantTimeEqual,
  hmacSha256Base64,
  normalizeCashfreeEnv,
  paiseToCashfreeRupees,
  paiseToCashfreeRupeeString,
  resolveCashfreeBaseUrl,
  verifyCashfreeWebhookSignature,
} from '../../../../supabase/functions/_shared/cashfree';

describe('S6 Shared Order & Payment Contracts (Cashfree)', () => {
  it('excludes unpaid or PAYMENT_PENDING Cashfree & historical Razorpay orders from kitchen queue visibility', () => {
    expect(isOrderVisibleInKitchenQueue('PAYMENT_PENDING', 'CASHFREE', 'PENDING')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PAYMENT_PENDING', 'CASHFREE', 'AUTHORIZED')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PAYMENT_PENDING', 'CASHFREE', 'FAILED')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PLACED', 'CASHFREE', 'PENDING')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PLACED', 'CASHFREE', 'AUTHORIZED')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PLACED', 'CASHFREE', 'CAPTURED')).toBe(true);
    expect(isOrderVisibleInKitchenQueue('CANCELLED', 'CASHFREE', 'REFUNDED')).toBe(true);
    expect(isOrderVisibleInKitchenQueue('PLACED', 'RAZORPAY', 'CAPTURED')).toBe(true);
    expect(isOrderVisibleInKitchenQueue('COMPLETED', 'PAY_AT_COUNTER', 'COLLECTED_AT_COUNTER')).toBe(true);
  });

  it('prevents canteen staff from advancing unpaid online orders', () => {
    expect(canStaffAdvanceOrder('PAYMENT_PENDING', 'CASHFREE', 'PENDING').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'CASHFREE', 'PENDING').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'CASHFREE', 'AUTHORIZED').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'CASHFREE', 'FAILED').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'CASHFREE', 'CAPTURED').ok).toBe(true);
    expect(canStaffAdvanceOrder('COMPLETED', 'CASHFREE', 'CAPTURED').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'RAZORPAY', 'CAPTURED').ok).toBe(true);
  });

  it('does not allow staff FSM transitions out of PAYMENT_PENDING directly', () => {
    expect(canTransitionOrderStatus('PAYMENT_PENDING', 'ACCEPTED')).toBe(false);
    expect(canTransitionOrderStatus('PAYMENT_PENDING', 'PREPARING')).toBe(false);
    expect(canTransitionOrderStatus('PAYMENT_PENDING', 'REJECTED')).toBe(false);
    expect(canCancelOrder('PAYMENT_PENDING')).toBe(true);
  });

  it('enforces online-only Cashfree active pilot method and full payment lifecycle metadata', () => {
    expect(PILOT_ACTIVE_PAYMENT_METHODS).toEqual(['CASHFREE']);
    expect(SERVER_PAYMENT_STATUSES).toEqual([
      'PENDING',
      'AUTHORIZED',
      'CAPTURED',
      'FAILED',
      'REFUNDED',
      'COLLECTED_AT_COUNTER',
      'CANCELLED',
    ]);
    expect(PAYMENT_STATUS_META.CAPTURED.isSettled).toBe(true);
    expect(PAYMENT_STATUS_META.CAPTURED.label).toBe('Paid Online via Cashfree');
    expect(PAYMENT_STATUS_META.AUTHORIZED.isSettled).toBe(false);
    expect(PAYMENT_STATUS_META.REFUNDED.isSettled).toBe(false);
    expect(formatPaiseToInr(7050)).toBe('₹70.50');
  });

  it('validates createCashfreeOrderInputSchema and verifyCashfreePaymentInputSchema without accepting client totals', () => {
    const validNew = createCashfreeOrderInputSchema.safeParse({
      canteenId: '22222222-2222-4222-8222-222222222205',
      items: [{ menuItemId: '33333333-3333-4333-8333-333333333301', quantity: 2 }],
      idempotencyKey: 'idem-key-123456',
    });
    expect(validNew.success).toBe(true);

    const invalidQty = createCashfreeOrderInputSchema.safeParse({
      canteenId: '22222222-2222-4222-8222-222222222205',
      items: [{ menuItemId: '33333333-3333-4333-8333-333333333301', quantity: 11 }],
      idempotencyKey: 'idem-key-123456',
    });
    expect(invalidQty.success).toBe(false);

    const validVerify = verifyCashfreePaymentInputSchema.safeParse({
      orderId: '11111111-1111-4111-8111-111111111111',
      cfOrderId: 'qb_11111111111141118111_a1',
    });
    expect(validVerify.success).toBe(true);
  });

  it('exposes approved Flame-Red brand tokens distinct from semantic green success', () => {
    expect(QUICKBITE_FLAME_PALETTE.primary).toBe('#D92B24');
    expect(QUICKBITE_FLAME_PALETTE.primaryDark).toBe('#A61E1E');
    expect(QUICKBITE_SEMANTIC_PALETTE.success).toBe('#15803D');
    expect(QUICKBITE_SEMANTIC_PALETTE.vegGreen).toBe('#15803D');
  });
});

describe('S6 Cashfree Currency Conversion, Environments & Webhook Verification', () => {
  it('converts integer paise to 2-decimal INR and back cleanly without float drift', () => {
    expect(paiseToCashfreeRupeeString(5000)).toBe('50.00');
    expect(paiseToCashfreeRupeeString(7050)).toBe('70.50');
    expect(paiseToCashfreeRupeeString(1999)).toBe('19.99');
    expect(paiseToCashfreeRupees(7050)).toBe(70.5);
    expect(cashfreeRupeesToPaise(19.99)).toBe(1999);
    expect(cashfreeRupeesToPaise('70.50')).toBe(7050);

    expect(normalizeCashfreeEnv(undefined)).toBe('sandbox');
    expect(normalizeCashfreeEnv('SANDBOX')).toBe('sandbox');
    expect(normalizeCashfreeEnv('production')).toBe('production');
    expect(resolveCashfreeBaseUrl('sandbox')).toBe('https://sandbox.cashfree.com/pg');
    expect(resolveCashfreeBaseUrl('production')).toBe('https://api.cashfree.com/pg');
  });

  it('verifies Cashfree webhook Base64(HMAC-SHA256(timestamp + rawBody, secret)) and rejects tampered signatures', async () => {
    const secretKey = 'cfsk_ma_test_unit_only_secret_123';
    const timestamp = '1733749000000';
    const rawBody = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      event_time: '2026-12-09T13:00:00+05:30',
      data: {
        order: {
          order_id: 'qb_11111111111141118111_a1',
          order_amount: 50.0,
          order_currency: 'INR',
        },
        payment: {
          cf_payment_id: 'cf_pay_987654321',
          payment_status: 'SUCCESS',
          payment_amount: 50.0,
          payment_currency: 'INR',
          payment_group: 'upi',
        },
      },
    });

    const validSignature = await hmacSha256Base64(secretKey, `${timestamp}${rawBody}`);

    expect(
      await verifyCashfreeWebhookSignature({
        timestamp,
        rawBody,
        signature: validSignature,
        secretKey,
      })
    ).toBe(true);

    expect(
      await verifyCashfreeWebhookSignature({
        timestamp,
        rawBody: rawBody.replace('50', '500'),
        signature: validSignature,
        secretKey,
      })
    ).toBe(false);

    expect(
      await verifyCashfreeWebhookSignature({
        timestamp: '1733749000001',
        rawBody,
        signature: validSignature,
        secretKey,
      })
    ).toBe(false);

    expect(
      await verifyCashfreeWebhookSignature({
        timestamp,
        rawBody,
        signature: '',
        secretKey,
      })
    ).toBe(false);

    expect(constantTimeEqual('abc=', 'abc=')).toBe(true);
    expect(constantTimeEqual('abc=', 'abcd')).toBe(false);
  });
});

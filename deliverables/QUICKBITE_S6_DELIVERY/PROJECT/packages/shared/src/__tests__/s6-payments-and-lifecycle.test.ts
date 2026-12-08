import { describe, expect, it } from 'vitest';

import {
  canCancelOrder,
  canStaffAdvanceOrder,
  canTransitionOrderStatus,
  createRazorpayOrderInputSchema,
  formatPaiseToInr,
  isOrderVisibleInKitchenQueue,
  PAYMENT_STATUS_META,
  PILOT_ACTIVE_PAYMENT_METHODS,
  QUICKBITE_FLAME_PALETTE,
  QUICKBITE_SEMANTIC_PALETTE,
  SERVER_PAYMENT_STATUSES,
  verifyRazorpayPaymentInputSchema,
} from '../index';
import {
  constantTimeEqual,
  hmacSha256Hex,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../../../../supabase/functions/_shared/razorpay';

describe('S6 Shared Order & Payment Contracts', () => {
  it('excludes unpaid or PAYMENT_PENDING Razorpay orders from kitchen queue visibility', () => {
    expect(isOrderVisibleInKitchenQueue('PAYMENT_PENDING', 'RAZORPAY', 'PENDING')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PAYMENT_PENDING', 'RAZORPAY', 'AUTHORIZED')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PAYMENT_PENDING', 'RAZORPAY', 'FAILED')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PLACED', 'RAZORPAY', 'PENDING')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PLACED', 'RAZORPAY', 'AUTHORIZED')).toBe(false);
    expect(isOrderVisibleInKitchenQueue('PLACED', 'RAZORPAY', 'CAPTURED')).toBe(true);
    expect(isOrderVisibleInKitchenQueue('CANCELLED', 'RAZORPAY', 'REFUNDED')).toBe(true);
    expect(isOrderVisibleInKitchenQueue('COMPLETED', 'PAY_AT_COUNTER', 'COLLECTED_AT_COUNTER')).toBe(true);
  });

  it('prevents canteen staff from advancing unpaid online orders', () => {
    expect(canStaffAdvanceOrder('PAYMENT_PENDING', 'RAZORPAY', 'PENDING').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'RAZORPAY', 'PENDING').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'RAZORPAY', 'AUTHORIZED').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'RAZORPAY', 'FAILED').ok).toBe(false);
    expect(canStaffAdvanceOrder('PLACED', 'RAZORPAY', 'CAPTURED').ok).toBe(true);
    expect(canStaffAdvanceOrder('COMPLETED', 'RAZORPAY', 'CAPTURED').ok).toBe(false);
  });

  it('does not allow staff FSM transitions out of PAYMENT_PENDING directly', () => {
    expect(canTransitionOrderStatus('PAYMENT_PENDING', 'ACCEPTED')).toBe(false);
    expect(canTransitionOrderStatus('PAYMENT_PENDING', 'PREPARING')).toBe(false);
    expect(canTransitionOrderStatus('PAYMENT_PENDING', 'REJECTED')).toBe(false);
    expect(canCancelOrder('PAYMENT_PENDING')).toBe(true);
  });

  it('enforces online-only Razorpay active pilot method and full payment lifecycle metadata', () => {
    expect(PILOT_ACTIVE_PAYMENT_METHODS).toEqual(['RAZORPAY']);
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
    expect(PAYMENT_STATUS_META.AUTHORIZED.isSettled).toBe(false);
    expect(PAYMENT_STATUS_META.REFUNDED.isSettled).toBe(false);
    expect(formatPaiseToInr(7050)).toBe('₹70.50');
  });

  it('validates createRazorpayOrderInputSchema without accepting client totals', () => {
    const validNew = createRazorpayOrderInputSchema.safeParse({
      canteenId: '22222222-2222-4222-8222-222222222205',
      items: [{ menuItemId: '33333333-3333-4333-8333-333333333301', quantity: 2 }],
      idempotencyKey: 'idem-key-123456',
    });
    expect(validNew.success).toBe(true);

    const invalidQty = createRazorpayOrderInputSchema.safeParse({
      canteenId: '22222222-2222-4222-8222-222222222205',
      items: [{ menuItemId: '33333333-3333-4333-8333-333333333301', quantity: 11 }],
      idempotencyKey: 'idem-key-123456',
    });
    expect(invalidQty.success).toBe(false);

    const validVerify = verifyRazorpayPaymentInputSchema.safeParse({
      orderId: '11111111-1111-4111-8111-111111111111',
      razorpayOrderId: 'order_Test12345',
      razorpayPaymentId: 'pay_Test12345',
      razorpaySignature: '0123456789abcdef0123456789abcdef',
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

describe('S6 Razorpay HMAC-SHA256 & Signature Verification', () => {
  it('verifies valid Razorpay Checkout HMAC-SHA256 signature and rejects tampered signatures', async () => {
    const keySecret = 'test_secret_unit_only_123';
    const orderId = 'order_QbTestOrder001';
    const paymentId = 'pay_QbTestPayment001';
    const expectedSig = await hmacSha256Hex(keySecret, `${orderId}|${paymentId}`);

    expect(
      await verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: expectedSig,
        keySecret,
      })
    ).toBe(true);

    expect(
      await verifyRazorpayCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: expectedSig.replace(/^./, expectedSig[0] === 'a' ? 'b' : 'a'),
        keySecret,
      })
    ).toBe(false);

    expect(
      await verifyRazorpayCheckoutSignature({
        razorpayOrderId: 'order_Different',
        razorpayPaymentId: paymentId,
        razorpaySignature: expectedSig,
        keySecret,
      })
    ).toBe(false);
  });

  it('verifies Razorpay Webhook raw body signature and rejects modified payloads', async () => {
    const webhookSecret = 'whsec_test_unit_only_999';
    const rawBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_WhTest123',
            order_id: 'order_WhTest123',
            amount: 5000,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const validSig = await hmacSha256Hex(webhookSecret, rawBody);

    expect(
      await verifyRazorpayWebhookSignature({
        rawBody,
        headerSignature: validSig,
        webhookSecret,
      })
    ).toBe(true);

    // Amount tampered in raw body must fail signature check
    const tamperedBody = rawBody.replace('5000', '100');
    expect(
      await verifyRazorpayWebhookSignature({
        rawBody: tamperedBody,
        headerSignature: validSig,
        webhookSecret,
      })
    ).toBe(false);

    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
  });
});

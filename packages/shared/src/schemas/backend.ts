import { z } from 'zod';

export const USER_ROLES = [
  'student',
  'canteen_owner',
  'canteen_staff',
  'platform_admin',
] as const;

export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;

export const PAYMENT_METHODS = ['CASHFREE', 'RAZORPAY', 'PAY_AT_COUNTER'] as const;
export const PILOT_ACTIVE_PAYMENT_METHODS = ['CASHFREE'] as const;
export const PILOT_PAYMENT_METHODS = PAYMENT_METHODS;

export const paymentMethodServerSchema = z.enum(PAYMENT_METHODS);
export const pilotPaymentMethodSchema = paymentMethodServerSchema;
export type PaymentMethodServer = z.infer<typeof paymentMethodServerSchema>;
export type PilotPaymentMethod = PaymentMethodServer;

export const CASHFREE_ENVIRONMENTS = ['sandbox', 'production'] as const;
export const cashfreeEnvironmentSchema = z.enum(CASHFREE_ENVIRONMENTS);
export type CashfreeEnvironment = z.infer<typeof cashfreeEnvironmentSchema>;

export const ONLINE_PAYMENT_LIFECYCLE_STATUSES = [
  'PENDING',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'REFUNDED',
] as const;

export const RAZORPAY_PAYMENT_LIFECYCLE_STATUSES = ONLINE_PAYMENT_LIFECYCLE_STATUSES;

export const cashfreeLifecycleStatusSchema = z.enum(
  ONLINE_PAYMENT_LIFECYCLE_STATUSES
);
export const razorpayLifecycleStatusSchema = cashfreeLifecycleStatusSchema;
export type CashfreeLifecycleStatus = z.infer<typeof cashfreeLifecycleStatusSchema>;
export type RazorpayLifecycleStatus = CashfreeLifecycleStatus;

export const SERVER_PAYMENT_STATUSES = [
  'PENDING',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'REFUNDED',
  'COLLECTED_AT_COUNTER',
  'CANCELLED',
] as const;

export const serverPaymentStatusSchema = z.enum(SERVER_PAYMENT_STATUSES);
export type ServerPaymentStatus = z.infer<typeof serverPaymentStatusSchema>;

export const PAYMENT_STATUS_META: Record<
  ServerPaymentStatus,
  {
    readonly label: string;
    readonly shortLabel: string;
    readonly isSettled: boolean;
  }
> = {
  PENDING: {
    label: 'Payment Pending',
    shortLabel: 'Pending',
    isSettled: false,
  },
  AUTHORIZED: {
    label: 'Payment Authorized (Awaiting Capture)',
    shortLabel: 'Authorized',
    isSettled: false,
  },
  CAPTURED: {
    label: 'Paid Online via Cashfree',
    shortLabel: 'Paid Online',
    isSettled: true,
  },
  FAILED: {
    label: 'Payment Failed',
    shortLabel: 'Failed',
    isSettled: false,
  },
  REFUNDED: {
    label: 'Refunded',
    shortLabel: 'Refunded',
    isSettled: false,
  },
  COLLECTED_AT_COUNTER: {
    label: 'Paid at Counter',
    shortLabel: 'Paid at Counter',
    isSettled: true,
  },
  CANCELLED: {
    label: 'Payment Cancelled',
    shortLabel: 'Cancelled',
    isSettled: false,
  },
};

export const placeOrderRpcItemSchema = z.object({
  menuItemId: z.string().uuid('Invalid menu item ID'),
  quantity: z.number().int().min(1).max(10),
});

export type PlaceOrderRpcItem = z.infer<typeof placeOrderRpcItemSchema>;

export const createCashfreeOrderInputSchema = z.union([
  z.object({
    canteenId: z.string().uuid('Invalid canteen ID'),
    items: z
      .array(placeOrderRpcItemSchema)
      .min(1, 'Cart cannot be empty')
      .max(50, 'Too many line items'),
    idempotencyKey: z.string().trim().min(6).max(120),
    forceNewAttempt: z.boolean().optional(),
  }),
  z.object({
    retryOrderId: z.string().uuid('Invalid order ID'),
    forceNewAttempt: z.boolean().optional(),
  }),
]);

export type CreateCashfreeOrderInput = z.infer<
  typeof createCashfreeOrderInputSchema
>;

export const verifyCashfreePaymentInputSchema = z.object({
  orderId: z.string().uuid('Invalid order ID'),
  cfOrderId: z.string().trim().min(3).max(120).optional(),
});

export type VerifyCashfreePaymentInput = z.infer<
  typeof verifyCashfreePaymentInputSchema
>;

export const getPaymentStatusInputSchema = z.object({
  orderId: z.string().uuid('Invalid order ID'),
});

export type GetPaymentStatusInput = z.infer<typeof getPaymentStatusInputSchema>;

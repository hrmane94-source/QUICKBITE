import { z } from 'zod';

export const USER_ROLES = [
  'student',
  'canteen_owner',
  'canteen_staff',
  'platform_admin',
] as const;

export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;

export const PILOT_PAYMENT_METHODS = ['PAY_AT_COUNTER'] as const;
export const pilotPaymentMethodSchema = z.enum(PILOT_PAYMENT_METHODS);
export type PilotPaymentMethod = z.infer<typeof pilotPaymentMethodSchema>;

export const SERVER_PAYMENT_STATUSES = [
  'PENDING',
  'COLLECTED_AT_COUNTER',
  'CANCELLED',
] as const;

export const serverPaymentStatusSchema = z.enum(SERVER_PAYMENT_STATUSES);
export type ServerPaymentStatus = z.infer<typeof serverPaymentStatusSchema>;

export const PAYMENT_STATUS_META: Record<
  ServerPaymentStatus,
  { readonly label: string; readonly isSettled: boolean }
> = {
  PENDING: {
    label: 'Pay at Counter (Due on pickup)',
    isSettled: false,
  },
  COLLECTED_AT_COUNTER: {
    label: 'Paid at Counter',
    isSettled: true,
  },
  CANCELLED: {
    label: 'Payment Cancelled',
    isSettled: false,
  },
};

export const placeOrderRpcItemSchema = z.object({
  menuItemId: z.string().uuid('Invalid menu item ID'),
  quantity: z.number().int().min(1).max(10),
});

export type PlaceOrderRpcItem = z.infer<typeof placeOrderRpcItemSchema>;

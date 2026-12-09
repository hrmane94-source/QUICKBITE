// =============================================================================
// Canonical Order Lifecycle Contract
// Reconciled single source of truth used by @quickbite/shared Zod schemas,
// apps/student-app, and apps/business-dashboard.
// =============================================================================

export const ORDER_PROGRESS_STATUSES = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED',
] as const;

export const TERMINAL_ORDER_STATUSES = [
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
] as const;

export const ALL_ORDER_STATUSES = [
  'PAYMENT_PENDING',
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
] as const;

export type CanonicalOrderStatus = (typeof ALL_ORDER_STATUSES)[number];
export type OrderProgressStatus = (typeof ORDER_PROGRESS_STATUSES)[number];

/** Alias preserved for backward compatibility across existing prototype imports */
export type PrototypeOrderStatus = CanonicalOrderStatus;
export const PROTOTYPE_ORDER_STATUSES = ORDER_PROGRESS_STATUSES;

export interface OrderStatusMeta {
  readonly status: CanonicalOrderStatus;
  readonly label: string;
  readonly description: string;
  readonly stepIndex: number; // 0..4 for normal progression, -1 for cancelled/rejected
  readonly isTerminal: boolean;
}

export const ORDER_STATUS_META: Record<CanonicalOrderStatus, OrderStatusMeta> = {
  PAYMENT_PENDING: {
    status: 'PAYMENT_PENDING',
    label: 'Awaiting Payment',
    description: 'Complete your online payment to confirm this order',
    stepIndex: -1,
    isTerminal: false,
  },
  PLACED: {
    status: 'PLACED',
    label: 'Order Placed',
    description: 'Your order has been placed and is awaiting canteen acceptance',
    stepIndex: 0,
    isTerminal: false,
  },
  ACCEPTED: {
    status: 'ACCEPTED',
    label: 'Order Accepted',
    description: 'The canteen has accepted your order',
    stepIndex: 1,
    isTerminal: false,
  },
  PREPARING: {
    status: 'PREPARING',
    label: 'Preparing',
    description: 'Your food is being prepared',
    stepIndex: 2,
    isTerminal: false,
  },
  READY_FOR_PICKUP: {
    status: 'READY_FOR_PICKUP',
    label: 'Ready for Pickup',
    description: 'Collect your order using your pickup token',
    stepIndex: 3,
    isTerminal: false,
  },
  COMPLETED: {
    status: 'COMPLETED',
    label: 'Completed',
    description: 'Your order has been collected',
    stepIndex: 4,
    isTerminal: true,
  },
  CANCELLED: {
    status: 'CANCELLED',
    label: 'Cancelled',
    description: 'This order was cancelled before preparation started',
    stepIndex: -1,
    isTerminal: true,
  },
  REJECTED: {
    status: 'REJECTED',
    label: 'Rejected',
    description: 'The canteen could not accept this order',
    stepIndex: -1,
    isTerminal: true,
  },
};

export const ORDER_NEXT_STATUS: Record<
  CanonicalOrderStatus,
  CanonicalOrderStatus | null
> = {
  PAYMENT_PENDING: null,
  PLACED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'READY_FOR_PICKUP',
  READY_FOR_PICKUP: 'COMPLETED',
  COMPLETED: null,
  CANCELLED: null,
  REJECTED: null,
};

export const ORDER_NEXT_ACTION_LABEL: Record<
  CanonicalOrderStatus,
  string | null
> = {
  PAYMENT_PENDING: null,
  PLACED: 'Accept Order',
  ACCEPTED: 'Start Preparing',
  PREPARING: 'Mark Ready for Pickup',
  READY_FOR_PICKUP: 'Mark Completed',
  COMPLETED: null,
  CANCELLED: null,
  REJECTED: null,
};

/**
 * Simple, explicit cancellation eligibility rule:
 * Students may cancel an order ONLY while status is PLACED or ACCEPTED
 * (before kitchen preparation begins at PREPARING).
 */
export const CANCELLABLE_ORDER_STATUSES: readonly CanonicalOrderStatus[] = [
  'PAYMENT_PENDING',
  'PLACED',
  'ACCEPTED',
];

/**
 * Simple, explicit rejection eligibility rule:
 * Canteen staff may reject an incoming order ONLY while it is PLACED.
 */
export const REJECTABLE_ORDER_STATUSES: readonly CanonicalOrderStatus[] = [
  'PLACED',
];

export function isTerminalOrderStatus(status: CanonicalOrderStatus): boolean {
  return ORDER_STATUS_META[status].isTerminal;
}

export function canCancelOrder(status: CanonicalOrderStatus): boolean {
  return CANCELLABLE_ORDER_STATUSES.includes(status);
}

export function canRejectOrder(status: CanonicalOrderStatus): boolean {
  return REJECTABLE_ORDER_STATUSES.includes(status);
}

/**
 * Validates all legal lifecycle transitions:
 * - Forward single-step: PLACED -> ACCEPTED -> PREPARING -> READY_FOR_PICKUP -> COMPLETED
 * - Cancellation: PLACED | ACCEPTED -> CANCELLED
 * - Rejection: PLACED -> REJECTED
 * Rejects skipped stages, backward moves, and any move out of terminal states.
 */
export function canTransitionOrderStatus(
  currentStatus: CanonicalOrderStatus,
  targetStatus: CanonicalOrderStatus
): boolean {
  if (isTerminalOrderStatus(currentStatus)) {
    return false;
  }
  if (targetStatus === 'CANCELLED') {
    return canCancelOrder(currentStatus);
  }
  if (targetStatus === 'REJECTED') {
    return canRejectOrder(currentStatus);
  }
  return ORDER_NEXT_STATUS[currentStatus] === targetStatus;
}

export type TransitionResult =
  | { readonly ok: true; readonly nextStatus: CanonicalOrderStatus }
  | { readonly ok: false; readonly reason: string };

export function advanceOrderStatus(
  currentStatus: CanonicalOrderStatus,
  requestedNextStatus?: CanonicalOrderStatus
): TransitionResult {
  if (isTerminalOrderStatus(currentStatus)) {
    return {
      ok: false,
      reason: `${ORDER_STATUS_META[currentStatus].label} orders are in a terminal state and cannot progress further.`,
    };
  }

  const expectedNext = ORDER_NEXT_STATUS[currentStatus];
  const target = requestedNextStatus ?? expectedNext;

  if (!target || !canTransitionOrderStatus(currentStatus, target)) {
    return {
      ok: false,
      reason: `Invalid transition from ${currentStatus} to ${String(target)}. Expected ${String(expectedNext)}.`,
    };
  }

  return { ok: true, nextStatus: target };
}

export function cancelOrderStatus(
  currentStatus: CanonicalOrderStatus
): TransitionResult {
  if (isTerminalOrderStatus(currentStatus)) {
    return {
      ok: false,
      reason: `${ORDER_STATUS_META[currentStatus].label} orders cannot be cancelled.`,
    };
  }
  if (!canCancelOrder(currentStatus)) {
    return {
      ok: false,
      reason:
        'Orders cannot be cancelled once food preparation has started.',
    };
  }
  return { ok: true, nextStatus: 'CANCELLED' };
}

export function rejectOrderStatus(
  currentStatus: CanonicalOrderStatus
): TransitionResult {
  if (isTerminalOrderStatus(currentStatus)) {
    return {
      ok: false,
      reason: `${ORDER_STATUS_META[currentStatus].label} orders cannot be rejected.`,
    };
  }
  if (!canRejectOrder(currentStatus)) {
    return {
      ok: false,
      reason: 'Only newly placed orders awaiting acceptance can be rejected.',
    };
  }
  return { ok: true, nextStatus: 'REJECTED' };
}

/**
 * Formats an integer amount in paise to an INR display string without floating-point math.
 */
export function formatPaiseToInr(paise: number): string {
  const safePaise = Math.trunc(paise);
  const sign = safePaise < 0 ? '-' : '';
  const absPaise = Math.abs(safePaise);
  const rupees = Math.floor(absPaise / 100);
  const remainder = absPaise % 100;
  if (remainder === 0) {
    return `${sign}₹${rupees}`;
  }
  return `${sign}₹${rupees}.${remainder.toString().padStart(2, '0')}`;
}

export function isOnlinePaymentMethod(paymentMethod: string): boolean {
  return paymentMethod === 'CASHFREE' || paymentMethod === 'RAZORPAY';
}

/**
 * Kitchen visibility invariant matching PostgreSQL RLS & queue guards:
 * Unpaid/incomplete online checkouts (PAYMENT_PENDING or uncaptured) must NEVER
 * appear in the kitchen queue.
 */
export function isOrderVisibleInKitchenQueue(
  status: string,
  paymentMethod: string,
  paymentStatus: string
): boolean {
  if (status === 'PAYMENT_PENDING') {
    return false;
  }
  if (isOnlinePaymentMethod(paymentMethod)) {
    return paymentStatus === 'CAPTURED' || paymentStatus === 'REFUNDED';
  }
  return true;
}

/**
 * Staff preparation invariant:
 * Canteen staff may accept, prepare, ready, or complete an order ONLY once
 * payment is captured (for online orders) or counter-payment is permitted.
 */
export function canStaffAdvanceOrder(
  status: CanonicalOrderStatus,
  paymentMethod: string,
  paymentStatus: string
): { readonly ok: boolean; readonly reason?: string } {
  if (status === 'PAYMENT_PENDING') {
    return {
      ok: false,
      reason: 'Unpaid checkout attempts cannot enter kitchen preparation.',
    };
  }
  if (isTerminalOrderStatus(status)) {
    return {
      ok: false,
      reason: `${ORDER_STATUS_META[status].label} orders cannot be modified.`,
    };
  }
  if (isOnlinePaymentMethod(paymentMethod) && paymentStatus !== 'CAPTURED') {
    return {
      ok: false,
      reason: `Cannot advance online order while payment status is ${paymentStatus}.`,
    };
  }
  return { ok: true };
}

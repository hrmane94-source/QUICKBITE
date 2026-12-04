// =============================================================================
// Shared Order Lifecycle Contract (Frontend Prototype)
// Used consistently by both apps/student-app and apps/business-dashboard.
// =============================================================================

export const PROTOTYPE_ORDER_STATUSES = [
  'CONFIRMED',
  'ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED',
] as const;

export type PrototypeOrderStatus = (typeof PROTOTYPE_ORDER_STATUSES)[number];

export interface OrderStatusMeta {
  readonly status: PrototypeOrderStatus;
  readonly label: string;
  readonly description: string;
  readonly stepIndex: number;
}

export const ORDER_STATUS_META: Record<PrototypeOrderStatus, OrderStatusMeta> = {
  CONFIRMED: {
    status: 'CONFIRMED',
    label: 'Order Confirmed',
    description: 'Your order has been placed',
    stepIndex: 0,
  },
  ACCEPTED: {
    status: 'ACCEPTED',
    label: 'Order Accepted',
    description: 'The canteen has accepted your order',
    stepIndex: 1,
  },
  PREPARING: {
    status: 'PREPARING',
    label: 'Preparing',
    description: 'Your food is being prepared',
    stepIndex: 2,
  },
  READY_FOR_PICKUP: {
    status: 'READY_FOR_PICKUP',
    label: 'Ready for Pickup',
    description: 'Collect your order using your pickup token',
    stepIndex: 3,
  },
  COMPLETED: {
    status: 'COMPLETED',
    label: 'Completed',
    description: 'Your order has been collected',
    stepIndex: 4,
  },
};

export const ORDER_NEXT_STATUS: Record<
  PrototypeOrderStatus,
  PrototypeOrderStatus | null
> = {
  CONFIRMED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'READY_FOR_PICKUP',
  READY_FOR_PICKUP: 'COMPLETED',
  COMPLETED: null,
};

export const ORDER_NEXT_ACTION_LABEL: Record<
  PrototypeOrderStatus,
  string | null
> = {
  CONFIRMED: 'Accept Order',
  ACCEPTED: 'Start Preparing',
  PREPARING: 'Mark Ready for Pickup',
  READY_FOR_PICKUP: 'Mark Completed',
  COMPLETED: null,
};

/**
 * Validates that an order transitions strictly one step forward in the lifecycle:
 * CONFIRMED -> ACCEPTED -> PREPARING -> READY_FOR_PICKUP -> COMPLETED.
 * Rejects stage skipping, backward transitions, and updates after COMPLETED.
 */
export function canTransitionOrderStatus(
  currentStatus: PrototypeOrderStatus,
  targetStatus: PrototypeOrderStatus
): boolean {
  return ORDER_NEXT_STATUS[currentStatus] === targetStatus;
}

export type TransitionResult =
  | { readonly ok: true; readonly nextStatus: PrototypeOrderStatus }
  | { readonly ok: false; readonly reason: string };

export function advanceOrderStatus(
  currentStatus: PrototypeOrderStatus,
  requestedNextStatus?: PrototypeOrderStatus
): TransitionResult {
  const expectedNext = ORDER_NEXT_STATUS[currentStatus];
  if (!expectedNext) {
    return {
      ok: false,
      reason: 'Completed orders cannot progress further.',
    };
  }

  const target = requestedNextStatus ?? expectedNext;
  if (!canTransitionOrderStatus(currentStatus, target)) {
    return {
      ok: false,
      reason: `Invalid transition from ${currentStatus} to ${target}. Expected ${expectedNext}.`,
    };
  }

  return { ok: true, nextStatus: target };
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

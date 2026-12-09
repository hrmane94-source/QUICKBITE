import {
  type CanonicalOrderStatus,
  canStaffAdvanceOrder,
  canTransitionOrderStatus,
  type Database,
  formatPaiseToInr,
  isOnlinePaymentMethod,
  isOrderVisibleInKitchenQueue,
  ORDER_NEXT_STATUS,
  ORDER_STATUS_META,
  type ServerPaymentStatus,
} from '@quickbite/shared';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { requireBusinessSupabaseClient, supabase } from '../lib/supabase';

type OrderRow = Database['public']['Tables']['orders']['Row'];
type OrderItemRow = Database['public']['Tables']['order_items']['Row'];

interface OrderWithItemsRow extends OrderRow {
  order_items: OrderItemRow[] | null;
}

export type OrderFilterTab =
  | 'ALL'
  | 'NEW'
  | 'PREPARING'
  | 'READY'
  | 'COMPLETED'
  | 'CANCELLED_REJECTED';

export type RealtimeConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'reconnecting';

export interface DashboardOrderItem {
  id: string;
  menuItemId: string | null;
  itemName: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  isVeg: boolean;
  visualVariant: string;
}

export interface DashboardOrder {
  id: string;
  orderNumber: string;
  pickupToken: string;
  canteenId: string;
  studentId: string | null;
  customerDisplayName: string;
  status: CanonicalOrderStatus;
  paymentMethod: string;
  paymentStatus: ServerPaymentStatus;
  activeCfOrderId: string | null;
  activeCfPaymentId: string | null;
  activeRazorpayOrderId: string | null;
  activeRazorpayPaymentId: string | null;
  paidAt: string | null;
  refundedAt: string | null;
  subtotalPaise: number;
  chargesPaise: number;
  totalPaise: number;
  estimatedPickupMinutes: number;
  cancellationReason: string | null;
  rejectionReason: string | null;
  createdAt: string;
  createdAtLabel: string;
  acceptedAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  rejectedAt: string | null;
  items: DashboardOrderItem[];
}

export interface OrderDashboardCounts {
  total: number;
  today: number;
  placed: number;
  preparing: number;
  ready: number;
  completed: number;
  cancelledRejected: number;
  activeQueue: number;
  onlineRevenuePaise: number;
  collectedCounterRevenuePaise: number;
  pendingCollectionPaise: number;
  refundedPaise: number;
}

export interface DashboardFeedback {
  kind: 'success' | 'error';
  message: string;
}

const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const IST_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

function formatOrderTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return IST_TIMESTAMP_FORMATTER.format(date);
}

function getIstDateKey(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '';
  return IST_DATE_FORMATTER.format(date);
}

function mapOrderItemRow(row: OrderItemRow): DashboardOrderItem {
  return {
    id: row.id,
    menuItemId: row.menu_item_id,
    itemName: row.item_name,
    quantity: row.quantity,
    unitPricePaise: row.unit_price_paise,
    lineTotalPaise: row.line_total_paise,
    isVeg: row.is_veg,
    visualVariant: row.visual_variant,
  };
}

function mapOrderRow(
  row: OrderRow,
  items: DashboardOrderItem[]
): DashboardOrder {
  return {
    id: row.id,
    orderNumber: row.order_number,
    pickupToken: row.pickup_token,
    canteenId: row.canteen_id,
    studentId: row.student_id,
    customerDisplayName: row.customer_display_name,
    status: row.status as CanonicalOrderStatus,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status as ServerPaymentStatus,
    activeCfOrderId: row.active_cf_order_id,
    activeCfPaymentId: row.active_cf_payment_id,
    activeRazorpayOrderId: row.active_razorpay_order_id,
    activeRazorpayPaymentId: row.active_razorpay_payment_id,
    paidAt: row.paid_at,
    refundedAt: row.refunded_at,
    subtotalPaise: row.subtotal_paise,
    chargesPaise: row.charges_paise,
    totalPaise: row.total_paise,
    estimatedPickupMinutes: row.estimated_pickup_minutes,
    cancellationReason: row.cancellation_reason,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
    createdAtLabel: formatOrderTimestamp(row.created_at),
    acceptedAt: row.accepted_at,
    preparingAt: row.preparing_at,
    readyAt: row.ready_at,
    completedAt: row.completed_at,
    cancelledAt: row.cancelled_at,
    rejectedAt: row.rejected_at,
    items,
  };
}

function mapJoinedOrderRow(row: OrderWithItemsRow): DashboardOrder {
  const sortedItems = [...(row.order_items ?? [])]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(mapOrderItemRow);

  return mapOrderRow(row, sortedItems);
}

function sortOrdersNewestFirst(list: DashboardOrder[]): DashboardOrder[] {
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function isVisibleDashboardOrder(
  row: Pick<OrderRow, 'status' | 'payment_method' | 'payment_status'>
): boolean {
  return isOrderVisibleInKitchenQueue(
    row.status,
    row.payment_method,
    row.payment_status
  );
}

export function matchesFilterTab(
  status: CanonicalOrderStatus,
  tab: OrderFilterTab
): boolean {
  switch (tab) {
    case 'ALL':
      return true;
    case 'NEW':
      return status === 'PLACED';
    case 'PREPARING':
      return status === 'ACCEPTED' || status === 'PREPARING';
    case 'READY':
      return status === 'READY_FOR_PICKUP';
    case 'COMPLETED':
      return status === 'COMPLETED';
    case 'CANCELLED_REJECTED':
      return status === 'CANCELLED' || status === 'REJECTED';
  }
}

export function useDashboardOrders(canteenId: string | null) {
  const [orders, setOrders] = useState<DashboardOrder[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeConnectionStatus>('idle');
  const [busyOrderIds, setBusyOrderIds] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<DashboardFeedback | null>(null);

  const activeCanteenIdRef = useRef<string | null>(canteenId);
  activeCanteenIdRef.current = canteenId;
  const ordersRef = useRef<DashboardOrder[]>(orders);
  ordersRef.current = orders;

  const setOrderBusy = useCallback((orderId: string, busy: boolean) => {
    setBusyOrderIds((prev) => {
      if (busy) {
        return { ...prev, [orderId]: true };
      }
      const next = { ...prev };
      delete next[orderId];
      return next;
    });
  }, []);

  const upsertOrderRow = useCallback((updatedRow: OrderRow) => {
    if (!isVisibleDashboardOrder(updatedRow)) {
      setOrders((prev) => prev.filter((order) => order.id !== updatedRow.id));
      return;
    }

    setOrders((prev) => {
      const existing = prev.find((o) => o.id === updatedRow.id);
      const mapped = mapOrderRow(updatedRow, existing?.items ?? []);
      if (!existing) {
        return sortOrdersNewestFirst([mapped, ...prev]);
      }
      return prev.map((order) => (order.id === updatedRow.id ? mapped : order));
    });
  }, []);

  const fetchSingleOrderWithItems = useCallback(
    async (orderId: string, targetCanteenId: string) => {
      if (!supabase) return;
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('id', orderId)
        .eq('canteen_id', targetCanteenId)
        .neq('status', 'PAYMENT_PENDING')
        .maybeSingle();

      if (error || !data) return;
      if (activeCanteenIdRef.current !== targetCanteenId) return;

      const row = data as unknown as OrderWithItemsRow;
      if (!isVisibleDashboardOrder(row)) {
        setOrders((prev) => prev.filter((o) => o.id !== row.id));
        return;
      }

      const mapped = mapJoinedOrderRow(row);
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === mapped.id);
        if (exists) {
          return prev.map((o) => (o.id === mapped.id ? mapped : o));
        }
        return sortOrdersNewestFirst([mapped, ...prev]);
      });
    },
    []
  );

  const fetchOrders = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (!canteenId || !supabase) {
        setOrders([]);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      if (mode === 'initial') setIsLoading(true);
      else setIsRefreshing(true);

      try {
        const { data, error } = await supabase
          .from('orders')
          .select('*, order_items(*)')
          .eq('canteen_id', canteenId)
          .neq('status', 'PAYMENT_PENDING')
          .order('created_at', { ascending: false });

        if (activeCanteenIdRef.current !== canteenId) return;

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Failed to load order queue: ${error.message}`,
          });
          return;
        }

        const mapped = ((data ?? []) as unknown as OrderWithItemsRow[])
          .filter(isVisibleDashboardOrder)
          .map(mapJoinedOrderRow);
        setOrders(mapped);
      } catch (err: unknown) {
        if (activeCanteenIdRef.current !== canteenId) return;
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected error loading orders.',
        });
      } finally {
        if (activeCanteenIdRef.current === canteenId) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [canteenId]
  );

  useEffect(() => {
    setFeedback(null);
    setBusyOrderIds({});

    if (!canteenId || !supabase) {
      setOrders([]);
      setRealtimeStatus('idle');
      return;
    }

    void fetchOrders('initial');

    setRealtimeStatus('connecting');
    const bizChannelName = `business-orders:${canteenId}:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = supabase
      .channel(bizChannelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `canteen_id=eq.${canteenId}`,
        },
        (payload) => {
          if (activeCanteenIdRef.current !== canteenId) return;

          if (payload.eventType === 'INSERT') {
            const newRow = payload.new as OrderRow;
            if (!isVisibleDashboardOrder(newRow)) {
              return;
            }
            void fetchSingleOrderWithItems(newRow.id, canteenId);
            return;
          }

          if (payload.eventType === 'UPDATE') {
            const updatedRow = payload.new as OrderRow;
            if (!isVisibleDashboardOrder(updatedRow)) {
              setOrders((prev) => prev.filter((o) => o.id !== updatedRow.id));
              return;
            }

            const alreadyInQueue = ordersRef.current.some(
              (o) => o.id === updatedRow.id
            );
            if (!alreadyInQueue) {
              // Order transitioned from hidden (e.g. PAYMENT_PENDING) into visible (PLACED + CAPTURED)
              void fetchSingleOrderWithItems(updatedRow.id, canteenId);
              return;
            }

            setOrders((prev) =>
              prev.map((o) =>
                o.id === updatedRow.id ? mapOrderRow(updatedRow, o.items) : o
              )
            );
            return;
          }

          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as Partial<OrderRow>;
            if (oldRow.id) {
              setOrders((prev) => prev.filter((o) => o.id !== oldRow.id));
            }
          }
        }
      )
      .subscribe((status) => {
        if (activeCanteenIdRef.current !== canteenId) return;
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('live');
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          setRealtimeStatus('reconnecting');
        }
      });

    return () => {
      if (supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [canteenId, fetchOrders, fetchSingleOrderWithItems]);

  const counts = useMemo<OrderDashboardCounts>(() => {
    const todayKey = getIstDateKey(new Date());
    let today = 0;
    let placed = 0;
    let preparing = 0;
    let ready = 0;
    let completed = 0;
    let cancelledRejected = 0;
    let onlineRevenuePaise = 0;
    let collectedCounterRevenuePaise = 0;
    let pendingCollectionPaise = 0;
    let refundedPaise = 0;

    for (const order of orders) {
      if (getIstDateKey(order.createdAt) === todayKey) {
        today += 1;
      }

      switch (order.status) {
        case 'PLACED':
          placed += 1;
          break;
        case 'ACCEPTED':
        case 'PREPARING':
          preparing += 1;
          break;
        case 'READY_FOR_PICKUP':
          ready += 1;
          break;
        case 'COMPLETED':
          completed += 1;
          break;
        case 'CANCELLED':
        case 'REJECTED':
          cancelledRejected += 1;
          break;
      }

      if (
        isOnlinePaymentMethod(order.paymentMethod) &&
        order.paymentStatus === 'CAPTURED'
      ) {
        onlineRevenuePaise += order.totalPaise;
      } else if (
        order.paymentMethod === 'PAY_AT_COUNTER' &&
        order.paymentStatus === 'COLLECTED_AT_COUNTER'
      ) {
        collectedCounterRevenuePaise += order.totalPaise;
      } else if (
        order.paymentMethod === 'PAY_AT_COUNTER' &&
        order.paymentStatus === 'PENDING' &&
        order.status !== 'CANCELLED' &&
        order.status !== 'REJECTED'
      ) {
        pendingCollectionPaise += order.totalPaise;
      }

      if (order.paymentStatus === 'REFUNDED') {
        refundedPaise += order.totalPaise;
      }
    }

    return {
      total: orders.length,
      today,
      placed,
      preparing,
      ready,
      completed,
      cancelledRejected,
      activeQueue: placed + preparing + ready,
      onlineRevenuePaise,
      collectedCounterRevenuePaise,
      pendingCollectionPaise,
      refundedPaise,
    };
  }, [orders]);

  const transitionOrder = useCallback(
    async (
      orderId: string,
      targetStatus: CanonicalOrderStatus,
      options?: { reason?: string; markPaymentCollected?: boolean }
    ): Promise<boolean> => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) {
        setFeedback({ kind: 'error', message: 'Order not found in queue.' });
        return false;
      }

      if (!canTransitionOrderStatus(target.status, targetStatus)) {
        setFeedback({
          kind: 'error',
          message: `Cannot transition token ${target.pickupToken} from ${ORDER_STATUS_META[target.status].label} to ${ORDER_STATUS_META[targetStatus].label}.`,
        });
        return false;
      }

      if (target.status === 'PAYMENT_PENDING') {
        setFeedback({
          kind: 'error',
          message:
            'Unpaid checkout attempts cannot be modified by kitchen staff.',
        });
        return false;
      }

      if (targetStatus !== 'REJECTED' && targetStatus !== 'CANCELLED') {
        const advanceGuard = canStaffAdvanceOrder(
          target.status,
          target.paymentMethod,
          target.paymentStatus
        );
        if (!advanceGuard.ok) {
          setFeedback({
            kind: 'error',
            message:
              advanceGuard.reason ??
              `Cannot advance token ${target.pickupToken} while payment is unverified.`,
          });
          return false;
        }
      }

      if (
        options?.markPaymentCollected &&
        target.paymentMethod !== 'PAY_AT_COUNTER'
      ) {
        setFeedback({
          kind: 'error',
          message: `Token ${target.pickupToken} is an online order and cannot be marked as cash collected.`,
        });
        return false;
      }

      const trimmedReason = options?.reason?.trim() ?? '';
      if (targetStatus === 'REJECTED' && !trimmedReason) {
        setFeedback({
          kind: 'error',
          message: 'Please provide a rejection reason before rejecting an order.',
        });
        return false;
      }

      setOrderBusy(orderId, true);
      try {
        const client = requireBusinessSupabaseClient();
        const markPaymentCollected =
          target.paymentMethod === 'PAY_AT_COUNTER' &&
          Boolean(options?.markPaymentCollected);

        const { data, error } = await client.rpc('transition_order_status', {
          p_order_id: orderId,
          p_target_status: targetStatus,
          p_reason: trimmedReason || undefined,
          p_mark_payment_collected: markPaymentCollected,
        });

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Failed to update token ${target.pickupToken}: ${error.message}`,
          });
          return false;
        }

        if (data) {
          upsertOrderRow(data);
        }

        const prevLabel = ORDER_STATUS_META[target.status].label;
        const nextLabel = ORDER_STATUS_META[targetStatus].label;
        const paymentNote =
          targetStatus === 'COMPLETED' && markPaymentCollected
            ? ` • ${formatPaiseToInr(target.totalPaise)} collected at counter`
            : '';

        setFeedback({
          kind: 'success',
          message: `Token ${target.pickupToken} updated: ${prevLabel} → ${nextLabel}${paymentNote}`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error ? err.message : 'Unexpected order update error.',
        });
        return false;
      } finally {
        setOrderBusy(orderId, false);
      }
    },
    [orders, setOrderBusy, upsertOrderRow]
  );

  const advanceOrder = useCallback(
    async (
      orderId: string,
      options?: { markPaymentCollected?: boolean }
    ): Promise<boolean> => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) {
        setFeedback({ kind: 'error', message: 'Order not found.' });
        return false;
      }

      const advanceGuard = canStaffAdvanceOrder(
        target.status,
        target.paymentMethod,
        target.paymentStatus
      );
      if (!advanceGuard.ok) {
        setFeedback({
          kind: 'error',
          message:
            advanceGuard.reason ??
            `Cannot advance token ${target.pickupToken} until payment is verified.`,
        });
        return false;
      }

      const nextStatus = ORDER_NEXT_STATUS[target.status];
      if (!nextStatus) {
        setFeedback({
          kind: 'error',
          message: `${ORDER_STATUS_META[target.status].label} orders are in a terminal state.`,
        });
        return false;
      }

      return transitionOrder(orderId, nextStatus, options);
    },
    [orders, transitionOrder]
  );

  const rejectOrder = useCallback(
    async (orderId: string, reason: string): Promise<boolean> => {
      return transitionOrder(orderId, 'REJECTED', { reason });
    },
    [transitionOrder]
  );

  const collectCounterPayment = useCallback(
    async (orderId: string): Promise<boolean> => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) {
        setFeedback({ kind: 'error', message: 'Order not found.' });
        return false;
      }

      if (target.paymentMethod !== 'PAY_AT_COUNTER') {
        setFeedback({
          kind: 'error',
          message: `Token ${target.pickupToken} is an online order — counter cash collection is not allowed.`,
        });
        return false;
      }

      if (target.paymentStatus === 'COLLECTED_AT_COUNTER') {
        setFeedback({
          kind: 'error',
          message: `Counter payment for token ${target.pickupToken} has already been collected.`,
        });
        return false;
      }

      setOrderBusy(orderId, true);
      try {
        const client = requireBusinessSupabaseClient();
        const { data, error } = await client.rpc(
          'mark_counter_payment_collected',
          {
            p_order_id: orderId,
          }
        );

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Failed to collect payment for ${target.pickupToken}: ${error.message}`,
          });
          return false;
        }

        if (data) {
          upsertOrderRow(data);
        }

        setFeedback({
          kind: 'success',
          message: `Counter payment (${formatPaiseToInr(target.totalPaise)}) collected for token ${target.pickupToken}.`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected payment collection error.',
        });
        return false;
      } finally {
        setOrderBusy(orderId, false);
      }
    },
    [orders, setOrderBusy, upsertOrderRow]
  );

  const refreshOrders = useCallback(() => {
    return fetchOrders('refresh');
  }, [fetchOrders]);

  const clearFeedback = useCallback(() => {
    setFeedback(null);
  }, []);

  return {
    orders,
    counts,
    isLoading,
    isRefreshing,
    realtimeStatus,
    busyOrderIds,
    feedback,
    advanceOrder,
    rejectOrder,
    collectCounterPayment,
    refreshOrders,
    clearFeedback,
  };
}

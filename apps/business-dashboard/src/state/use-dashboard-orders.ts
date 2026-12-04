import {
  advanceOrderStatus,
  canTransitionOrderStatus,
  ORDER_STATUS_META,
  type PrototypeOrderStatus,
} from '@quickbite/shared';
import { useCallback, useMemo, useReducer } from 'react';

import {
  type DashboardOrder,
  INITIAL_DASHBOARD_ORDERS,
} from '../data/sample-orders';

export type OrderFilterTab = 'ALL' | 'NEW' | 'PREPARING' | 'READY' | 'COMPLETED';

interface DashboardState {
  orders: DashboardOrder[];
  feedback: { kind: 'success' | 'error'; message: string } | null;
}

type DashboardAction =
  | {
      type: 'ADVANCE_ORDER';
      orderId: string;
      nextStatus: PrototypeOrderStatus;
    }
  | { type: 'SET_ERROR'; message: string }
  | { type: 'CLEAR_FEEDBACK' }
  | { type: 'RESET_SAMPLE' };

const initialDashboardState: DashboardState = {
  orders: INITIAL_DASHBOARD_ORDERS,
  feedback: null,
};

function dashboardReducer(
  state: DashboardState,
  action: DashboardAction
): DashboardState {
  switch (action.type) {
    case 'ADVANCE_ORDER': {
      const target = state.orders.find((o) => o.id === action.orderId);
      if (!target) return state;
      if (!canTransitionOrderStatus(target.status, action.nextStatus)) {
        return {
          ...state,
          feedback: {
            kind: 'error',
            message: `Blocked invalid transition for token ${target.pickupToken}.`,
          },
        };
      }

      const prevLabel = ORDER_STATUS_META[target.status].label;
      const nextLabel = ORDER_STATUS_META[action.nextStatus].label;

      return {
        orders: state.orders.map((order) =>
          order.id === action.orderId
            ? { ...order, status: action.nextStatus }
            : order
        ),
        feedback: {
          kind: 'success',
          message: `Token ${target.pickupToken} updated: ${prevLabel} → ${nextLabel}`,
        },
      };
    }

    case 'SET_ERROR':
      return {
        ...state,
        feedback: { kind: 'error', message: action.message },
      };

    case 'CLEAR_FEEDBACK':
      return {
        ...state,
        feedback: null,
      };

    case 'RESET_SAMPLE':
      return {
        orders: INITIAL_DASHBOARD_ORDERS,
        feedback: {
          kind: 'success',
          message: 'Sample kitchen queue reset to initial prototype state.',
        },
      };

    default:
      return state;
  }
}

export function matchesFilterTab(
  status: PrototypeOrderStatus,
  tab: OrderFilterTab
): boolean {
  switch (tab) {
    case 'ALL':
      return true;
    case 'NEW':
      return status === 'CONFIRMED';
    case 'PREPARING':
      return status === 'ACCEPTED' || status === 'PREPARING';
    case 'READY':
      return status === 'READY_FOR_PICKUP';
    case 'COMPLETED':
      return status === 'COMPLETED';
  }
}

export function useDashboardOrders() {
  const [state, dispatch] = useReducer(dashboardReducer, initialDashboardState);

  const counts = useMemo(() => {
    let confirmedCount = 0;
    let preparingCount = 0;
    let readyCount = 0;
    let completedCount = 0;

    for (const order of state.orders) {
      if (order.status === 'CONFIRMED') confirmedCount += 1;
      else if (order.status === 'ACCEPTED' || order.status === 'PREPARING') {
        preparingCount += 1;
      } else if (order.status === 'READY_FOR_PICKUP') readyCount += 1;
      else if (order.status === 'COMPLETED') completedCount += 1;
    }

    return {
      total: state.orders.length,
      confirmed: confirmedCount,
      preparing: preparingCount,
      ready: readyCount,
      completed: completedCount,
    };
  }, [state.orders]);

  const advanceOrder = useCallback(
    (orderId: string, requestedNext?: PrototypeOrderStatus) => {
      const target = state.orders.find((o) => o.id === orderId);
      if (!target) {
        dispatch({ type: 'SET_ERROR', message: 'Order not found.' });
        return false;
      }

      const result = advanceOrderStatus(target.status, requestedNext);
      if (!result.ok) {
        dispatch({ type: 'SET_ERROR', message: result.reason });
        return false;
      }

      dispatch({
        type: 'ADVANCE_ORDER',
        orderId,
        nextStatus: result.nextStatus,
      });
      return true;
    },
    [state.orders]
  );

  const clearFeedback = useCallback(() => {
    dispatch({ type: 'CLEAR_FEEDBACK' });
  }, []);

  const resetSampleOrders = useCallback(() => {
    dispatch({ type: 'RESET_SAMPLE' });
  }, []);

  return {
    orders: state.orders,
    counts,
    feedback: state.feedback,
    advanceOrder,
    clearFeedback,
    resetSampleOrders,
  };
}

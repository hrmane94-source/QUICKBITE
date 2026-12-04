import {
  advanceOrderStatus,
  canTransitionOrderStatus,
  type PaymentMethod,
  type PrototypeOrderStatus,
} from '@quickbite/shared';
import React, { createContext, useCallback, useContext, useMemo, useReducer } from 'react';
import { Alert, Platform } from 'react-native';

import {
  type FoodVisualVariant,
  getCanteenById,
  SAMPLE_CAMPUSES,
  SAMPLE_CHARGES_PAISE,
  SAMPLE_MENU_ITEMS,
  type SampleCanteen,
  type SampleMenuItem,
} from '@/data/sample-catalog';

export type { PrototypeOrderStatus };

export interface CartLineItem {
  item: SampleMenuItem;
  quantity: number;
  lineTotalPaise: number;
}

export type SamplePaymentMethod = 'PAY_AT_COUNTER' | 'UPI_PROTOTYPE';

export interface PlacedOrderItemSnapshot {
  readonly menuItemId: string;
  readonly name: string;
  readonly unitPricePaise: number;
  readonly quantity: number;
  readonly lineTotalPaise: number;
  readonly isVeg: boolean;
  readonly visualVariant: FoodVisualVariant;
}

export interface PlacedOrder {
  readonly id: string;
  readonly pickupToken: string;
  readonly canteenId: string;
  readonly canteenName: string;
  readonly canteenLocation: string;
  readonly campusLabel: string;
  readonly estimatedPickupMinutes: number;
  readonly items: readonly PlacedOrderItemSnapshot[];
  readonly totalItems: number;
  readonly subtotalPaise: number;
  readonly chargesPaise: number;
  readonly totalPaise: number;
  readonly paymentMethod: SamplePaymentMethod;
  readonly sharedPaymentType: PaymentMethod;
  readonly paymentLabel: string;
  readonly status: PrototypeOrderStatus;
  readonly createdAtIso: string;
  readonly createdAtLabel: string;
  readonly statusUpdatedAtLabel: string;
}

interface CartState {
  selectedCampusId: string;
  cartCanteenId: string | null;
  quantities: Record<string, number>;
  orders: PlacedOrder[];
  orderSequence: number;
}

type CartAction =
  | { type: 'SET_CAMPUS'; campusId: string }
  | { type: 'ADD_ITEM'; item: SampleMenuItem }
  | { type: 'REPLACE_CART_WITH_ITEM'; item: SampleMenuItem }
  | { type: 'INCREMENT_ITEM'; itemId: string }
  | { type: 'DECREMENT_ITEM'; itemId: string }
  | { type: 'REMOVE_ITEM'; itemId: string }
  | { type: 'CLEAR_CART' }
  | { type: 'PLACE_ORDER'; order: PlacedOrder }
  | {
      type: 'UPDATE_ORDER_STATUS';
      orderId: string;
      nextStatus: PrototypeOrderStatus;
      updatedAtLabel: string;
    };

const initialState: CartState = {
  selectedCampusId: SAMPLE_CAMPUSES[0].id,
  cartCanteenId: null,
  quantities: {},
  orders: [],
  orderSequence: 1,
};

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'SET_CAMPUS':
      return {
        ...state,
        selectedCampusId: action.campusId,
      };

    case 'ADD_ITEM': {
      const currentQty = state.quantities[action.item.id] ?? 0;
      return {
        ...state,
        cartCanteenId: action.item.canteenId,
        quantities: {
          ...state.quantities,
          [action.item.id]: currentQty + 1,
        },
      };
    }

    case 'REPLACE_CART_WITH_ITEM':
      return {
        ...state,
        cartCanteenId: action.item.canteenId,
        quantities: {
          [action.item.id]: 1,
        },
      };

    case 'INCREMENT_ITEM': {
      const currentQty = state.quantities[action.itemId] ?? 0;
      return {
        ...state,
        quantities: {
          ...state.quantities,
          [action.itemId]: currentQty + 1,
        },
      };
    }

    case 'DECREMENT_ITEM': {
      const currentQty = state.quantities[action.itemId] ?? 0;
      if (currentQty <= 1) {
        const nextQuantities = { ...state.quantities };
        delete nextQuantities[action.itemId];
        const hasRemaining = Object.keys(nextQuantities).length > 0;
        return {
          ...state,
          cartCanteenId: hasRemaining ? state.cartCanteenId : null,
          quantities: nextQuantities,
        };
      }
      return {
        ...state,
        quantities: {
          ...state.quantities,
          [action.itemId]: currentQty - 1,
        },
      };
    }

    case 'REMOVE_ITEM': {
      const nextQuantities = { ...state.quantities };
      delete nextQuantities[action.itemId];
      const hasRemaining = Object.keys(nextQuantities).length > 0;
      return {
        ...state,
        cartCanteenId: hasRemaining ? state.cartCanteenId : null,
        quantities: nextQuantities,
      };
    }

    case 'CLEAR_CART':
      return {
        ...state,
        cartCanteenId: null,
        quantities: {},
      };

    case 'PLACE_ORDER':
      return {
        ...state,
        cartCanteenId: null,
        quantities: {},
        orders: [action.order, ...state.orders],
        orderSequence: state.orderSequence + 1,
      };

    case 'UPDATE_ORDER_STATUS':
      return {
        ...state,
        orders: state.orders.map((order) => {
          if (order.id !== action.orderId) return order;
          if (!canTransitionOrderStatus(order.status, action.nextStatus)) {
            return order;
          }
          return {
            ...order,
            status: action.nextStatus,
            statusUpdatedAtLabel: action.updatedAtLabel,
          };
        }),
      };

    default:
      return state;
  }
}

function generateOrderId(sequence: number, now: Date): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(sequence).padStart(3, '0');
  const suffix = Math.floor(100 + Math.random() * 900);
  return `QB-${yy}${mm}${dd}-${seq}${suffix}`;
}

function generatePickupToken(canteenName: string, sequence: number): string {
  const cleanInitial = canteenName.trim().charAt(0).toUpperCase() || 'Q';
  const tokenNumber = 100 + sequence;
  return `${cleanInitial}-${tokenNumber}`;
}

function formatOrderTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

interface CartContextValue {
  selectedCampusId: string;
  setSelectedCampusId: (campusId: string) => void;
  cartCanteen: SampleCanteen | undefined;
  cartItems: CartLineItem[];
  totalItems: number;
  subtotalPaise: number;
  chargesPaise: number;
  totalPaise: number;
  orders: PlacedOrder[];
  getItemQuantity: (itemId: string) => number;
  addItem: (item: SampleMenuItem) => void;
  incrementItem: (itemId: string) => void;
  decrementItem: (itemId: string) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  placeOrder: (paymentMethod: SamplePaymentMethod) => PlacedOrder | null;
  getOrderById: (orderId: string) => PlacedOrder | undefined;
  advanceOrderSimulation: (
    orderId: string,
    requestedStatus?: PrototypeOrderStatus
  ) => { ok: boolean; nextStatus?: PrototypeOrderStatus; reason?: string };
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, initialState);

  const setSelectedCampusId = useCallback((campusId: string) => {
    dispatch({ type: 'SET_CAMPUS', campusId });
  }, []);

  const addItem = useCallback(
    (item: SampleMenuItem) => {
      if (!item.isAvailable) return;

      const hasExistingItems = Object.keys(state.quantities).length > 0;
      if (hasExistingItems && state.cartCanteenId && state.cartCanteenId !== item.canteenId) {
        const currentCanteen = getCanteenById(state.cartCanteenId)?.name ?? 'your current canteen';
        const nextCanteen = getCanteenById(item.canteenId)?.name ?? 'this canteen';

        if (Platform.OS === 'web') {
          dispatch({ type: 'REPLACE_CART_WITH_ITEM', item });
          return;
        }

        Alert.alert(
          'Switch canteen cart?',
          `Your cart has items from ${currentCanteen}. Replace them with ${item.name} from ${nextCanteen}?`,
          [
            { text: 'Keep current', style: 'cancel' },
            {
              text: 'Replace cart',
              style: 'destructive',
              onPress: () => dispatch({ type: 'REPLACE_CART_WITH_ITEM', item }),
            },
          ]
        );
        return;
      }

      dispatch({ type: 'ADD_ITEM', item });
    },
    [state.cartCanteenId, state.quantities]
  );

  const incrementItem = useCallback((itemId: string) => {
    dispatch({ type: 'INCREMENT_ITEM', itemId });
  }, []);

  const decrementItem = useCallback((itemId: string) => {
    dispatch({ type: 'DECREMENT_ITEM', itemId });
  }, []);

  const removeItem = useCallback((itemId: string) => {
    dispatch({ type: 'REMOVE_ITEM', itemId });
  }, []);

  const clearCart = useCallback(() => {
    dispatch({ type: 'CLEAR_CART' });
  }, []);

  const getItemQuantity = useCallback(
    (itemId: string) => state.quantities[itemId] ?? 0,
    [state.quantities]
  );

  const cartItems = useMemo<CartLineItem[]>(() => {
    return Object.entries(state.quantities)
      .map(([itemId, quantity]) => {
        const item = SAMPLE_MENU_ITEMS.find((entry) => entry.id === itemId);
        if (!item || quantity <= 0) return null;
        return {
          item,
          quantity,
          lineTotalPaise: item.pricePaise * quantity,
        };
      })
      .filter((entry): entry is CartLineItem => entry !== null);
  }, [state.quantities]);

  const totalItems = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartItems]
  );

  const subtotalPaise = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.lineTotalPaise, 0),
    [cartItems]
  );

  const chargesPaise = totalItems > 0 ? SAMPLE_CHARGES_PAISE : 0;
  const totalPaise = subtotalPaise + chargesPaise;

  const cartCanteen = useMemo(
    () => (state.cartCanteenId ? getCanteenById(state.cartCanteenId) : undefined),
    [state.cartCanteenId]
  );

  const placeOrder = useCallback(
    (paymentMethod: SamplePaymentMethod): PlacedOrder | null => {
      if (cartItems.length === 0 || !cartCanteen) {
        return null;
      }

      const now = new Date();
      const timeLabel = formatOrderTime(now);
      const itemSnapshots: PlacedOrderItemSnapshot[] = cartItems.map((entry) => ({
        menuItemId: entry.item.id,
        name: entry.item.name,
        unitPricePaise: entry.item.pricePaise,
        quantity: entry.quantity,
        lineTotalPaise: entry.lineTotalPaise,
        isVeg: entry.item.isVeg,
        visualVariant: entry.item.visualVariant,
      }));

      const newOrder: PlacedOrder = {
        id: generateOrderId(state.orderSequence, now),
        pickupToken: generatePickupToken(cartCanteen.name, state.orderSequence),
        canteenId: cartCanteen.id,
        canteenName: cartCanteen.name,
        canteenLocation: cartCanteen.locationLabel,
        campusLabel: cartCanteen.campusLabel,
        estimatedPickupMinutes: cartCanteen.estimatedPickupMinutes,
        items: itemSnapshots,
        totalItems,
        subtotalPaise,
        chargesPaise,
        totalPaise,
        paymentMethod,
        sharedPaymentType: paymentMethod === 'UPI_PROTOTYPE' ? 'upi' : 'cash',
        paymentLabel:
          paymentMethod === 'UPI_PROTOTYPE' ? 'UPI (Prototype)' : 'Pay at Counter',
        status: 'CONFIRMED',
        createdAtIso: now.toISOString(),
        createdAtLabel: timeLabel,
        statusUpdatedAtLabel: timeLabel,
      };

      dispatch({ type: 'PLACE_ORDER', order: newOrder });
      return newOrder;
    },
    [
      cartCanteen,
      cartItems,
      chargesPaise,
      state.orderSequence,
      subtotalPaise,
      totalItems,
      totalPaise,
    ]
  );

  const getOrderById = useCallback(
    (orderId: string) => state.orders.find((order) => order.id === orderId),
    [state.orders]
  );

  const advanceOrderSimulation = useCallback(
    (orderId: string, requestedStatus?: PrototypeOrderStatus) => {
      const targetOrder = state.orders.find((order) => order.id === orderId);
      if (!targetOrder) {
        return { ok: false, reason: 'Order not found in current session.' };
      }

      const result = advanceOrderStatus(targetOrder.status, requestedStatus);
      if (!result.ok) {
        return { ok: false, reason: result.reason };
      }

      dispatch({
        type: 'UPDATE_ORDER_STATUS',
        orderId,
        nextStatus: result.nextStatus,
        updatedAtLabel: formatOrderTime(new Date()),
      });

      return { ok: true, nextStatus: result.nextStatus };
    },
    [state.orders]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      selectedCampusId: state.selectedCampusId,
      setSelectedCampusId,
      cartCanteen,
      cartItems,
      totalItems,
      subtotalPaise,
      chargesPaise,
      totalPaise,
      orders: state.orders,
      getItemQuantity,
      addItem,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
      placeOrder,
      getOrderById,
      advanceOrderSimulation,
    }),
    [
      state.selectedCampusId,
      setSelectedCampusId,
      cartCanteen,
      cartItems,
      totalItems,
      subtotalPaise,
      chargesPaise,
      totalPaise,
      state.orders,
      getItemQuantity,
      addItem,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
      placeOrder,
      getOrderById,
      advanceOrderSimulation,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}

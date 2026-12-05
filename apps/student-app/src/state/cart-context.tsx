import {
  advanceOrderStatus,
  cancelOrderStatus,
  canTransitionOrderStatus,
  rejectOrderStatus,
  type CanonicalOrderStatus,
  type PaymentMethod,
  type PrototypeOrderStatus,
} from '@quickbite/shared';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from 'react';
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
import { inMemoryCartPersistence } from '@/storage/cart-persistence';

export type { CanonicalOrderStatus, PrototypeOrderStatus };

export const MAX_CART_ITEM_QUANTITY = 10;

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
  readonly status: CanonicalOrderStatus;
  readonly createdAtIso: string;
  readonly createdAtLabel: string;
  readonly statusUpdatedAtLabel: string;
  readonly cancellationReason?: string;
  readonly rejectionReason?: string;
}

export type CartValidationResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly unavailableItemIds: string[];
      readonly isCanteenClosed: boolean;
    };

export type CartMutationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string };

export type PlaceOrderResult =
  | { readonly ok: true; readonly order: PlacedOrder }
  | { readonly ok: false; readonly reason: string };

export interface OrderTransitionActionResult {
  readonly ok: boolean;
  readonly nextStatus?: CanonicalOrderStatus;
  readonly reason?: string;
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
      nextStatus: CanonicalOrderStatus;
      updatedAtLabel: string;
      cancellationReason?: string;
      rejectionReason?: string;
    };

function showUserAlert(title: string, message: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(`${title}\n\n${message}`);
    }
    return;
  }
  Alert.alert(title, message);
}

function createInitialCartState(): CartState {
  const defaultCampusId = SAMPLE_CAMPUSES[0].id;
  const persisted = inMemoryCartPersistence.load();

  if (!persisted) {
    return {
      selectedCampusId: defaultCampusId,
      cartCanteenId: null,
      quantities: {},
      orders: [],
      orderSequence: 1,
    };
  }

  const validCampusId = SAMPLE_CAMPUSES.some(
    (c) => c.id === persisted.selectedCampusId
  )
    ? persisted.selectedCampusId
    : defaultCampusId;

  const sanitizedQuantities: Record<string, number> = {};
  for (const [itemId, rawQty] of Object.entries(persisted.quantities)) {
    const knownItem = SAMPLE_MENU_ITEMS.find((entry) => entry.id === itemId);
    if (!knownItem) continue;
    if (
      typeof rawQty !== 'number' ||
      !Number.isFinite(rawQty) ||
      Math.trunc(rawQty) <= 0
    ) {
      continue;
    }
    sanitizedQuantities[itemId] = Math.min(
      Math.trunc(rawQty),
      MAX_CART_ITEM_QUANTITY
    );
  }

  const hasItems = Object.keys(sanitizedQuantities).length > 0;
  const validCanteenId =
    hasItems &&
    persisted.cartCanteenId &&
    getCanteenById(persisted.cartCanteenId)
      ? persisted.cartCanteenId
      : null;

  return {
    selectedCampusId: validCampusId,
    cartCanteenId: validCanteenId,
    quantities: validCanteenId ? sanitizedQuantities : {},
    orders: [],
    orderSequence: 1,
  };
}

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'SET_CAMPUS':
      return {
        ...state,
        selectedCampusId: action.campusId,
      };

    case 'ADD_ITEM': {
      const currentQty = state.quantities[action.item.id] ?? 0;
      if (currentQty >= MAX_CART_ITEM_QUANTITY) {
        return state;
      }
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
      if (currentQty <= 0 || currentQty >= MAX_CART_ITEM_QUANTITY) {
        return state;
      }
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
      if (currentQty <= 0) {
        return state;
      }
      if (currentQty === 1) {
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
            cancellationReason:
              action.cancellationReason ?? order.cancellationReason,
            rejectionReason: action.rejectionReason ?? order.rejectionReason,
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
  persistenceModeLabel: string;
  getItemQuantity: (itemId: string) => number;
  addItem: (item: SampleMenuItem) => CartMutationResult;
  incrementItem: (itemId: string) => CartMutationResult;
  decrementItem: (itemId: string) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  validateCartForCheckout: () => CartValidationResult;
  placeOrder: (paymentMethod: SamplePaymentMethod) => PlaceOrderResult;
  getOrderById: (orderId: string) => PlacedOrder | undefined;
  advanceOrder: (
    orderId: string,
    requestedStatus?: CanonicalOrderStatus
  ) => OrderTransitionActionResult;
  advanceOrderSimulation: (
    orderId: string,
    requestedStatus?: CanonicalOrderStatus
  ) => OrderTransitionActionResult;
  cancelOrder: (orderId: string, reason?: string) => OrderTransitionActionResult;
  simulateOrderRejection: (
    orderId: string,
    reason?: string
  ) => OrderTransitionActionResult;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(
    cartReducer,
    undefined,
    createInitialCartState
  );

  useEffect(() => {
    inMemoryCartPersistence.save({
      selectedCampusId: state.selectedCampusId,
      cartCanteenId: state.cartCanteenId,
      quantities: state.quantities,
      updatedAtIso: new Date().toISOString(),
    });
  }, [state.selectedCampusId, state.cartCanteenId, state.quantities]);

  const setSelectedCampusId = useCallback((campusId: string) => {
    dispatch({ type: 'SET_CAMPUS', campusId });
  }, []);

  const addItem = useCallback(
    (item: SampleMenuItem): CartMutationResult => {
      if (!item.isAvailable) {
        const reason = `${item.name} is currently unavailable in sample data.`;
        showUserAlert('Item Unavailable', reason);
        return { ok: false, reason };
      }

      const canteen = getCanteenById(item.canteenId);
      if (!canteen || canteen.isOpen === false) {
        const reason =
          'This canteen is currently closed in sample data and cannot accept orders.';
        showUserAlert('Canteen Closed', reason);
        return { ok: false, reason };
      }

      const hasExistingItems = Object.keys(state.quantities).length > 0;
      if (
        hasExistingItems &&
        state.cartCanteenId &&
        state.cartCanteenId !== item.canteenId
      ) {
        const currentCanteen =
          getCanteenById(state.cartCanteenId)?.name ?? 'your current canteen';
        const nextCanteen = canteen.name;

        if (Platform.OS === 'web') {
          const shouldReplace =
            typeof window !== 'undefined' && typeof window.confirm === 'function'
              ? window.confirm(
                  `Your cart has items from ${currentCanteen}. Replace them with ${item.name} from ${nextCanteen}?`
                )
              : true;

          if (!shouldReplace) {
            return { ok: false, reason: 'Kept existing canteen cart.' };
          }

          dispatch({ type: 'REPLACE_CART_WITH_ITEM', item });
          return { ok: true };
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
        return { ok: true };
      }

      const currentQty = state.quantities[item.id] ?? 0;
      if (currentQty >= MAX_CART_ITEM_QUANTITY) {
        const reason = `You can add at most ${MAX_CART_ITEM_QUANTITY} of "${item.name}" per order.`;
        showUserAlert('Quantity Limit Reached', reason);
        return { ok: false, reason };
      }

      dispatch({ type: 'ADD_ITEM', item });
      return { ok: true };
    },
    [state.cartCanteenId, state.quantities]
  );

  const incrementItem = useCallback(
    (itemId: string): CartMutationResult => {
      const item = SAMPLE_MENU_ITEMS.find((entry) => entry.id === itemId);
      if (!item || !item.isAvailable) {
        const reason = 'This item is currently unavailable in sample data.';
        showUserAlert('Item Unavailable', reason);
        return { ok: false, reason };
      }

      const canteen = getCanteenById(item.canteenId);
      if (!canteen || canteen.isOpen === false) {
        const reason =
          'This canteen is currently closed in sample data and cannot accept orders.';
        showUserAlert('Canteen Closed', reason);
        return { ok: false, reason };
      }

      const currentQty = state.quantities[itemId] ?? 0;
      if (currentQty >= MAX_CART_ITEM_QUANTITY) {
        const reason = `Maximum ${MAX_CART_ITEM_QUANTITY} units per item allowed in a single order.`;
        showUserAlert('Quantity Limit Reached', reason);
        return { ok: false, reason };
      }

      dispatch({ type: 'INCREMENT_ITEM', itemId });
      return { ok: true };
    },
    [state.quantities]
  );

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

  const validateCartForCheckout = useCallback((): CartValidationResult => {
    const entries = Object.entries(state.quantities);
    if (entries.length === 0 || cartItems.length === 0) {
      return {
        ok: false,
        reason: 'Your cart is empty. Add items before checking out.',
        unavailableItemIds: [],
        isCanteenClosed: false,
      };
    }

    if (!cartCanteen || cartCanteen.isOpen === false) {
      return {
        ok: false,
        reason: cartCanteen
          ? `${cartCanteen.name} is currently closed in sample data and cannot accept orders.`
          : 'Selected canteen is unavailable.',
        unavailableItemIds: [],
        isCanteenClosed: true,
      };
    }

    const unavailableItemIds: string[] = [];
    for (const [itemId, qty] of entries) {
      const item = SAMPLE_MENU_ITEMS.find((entry) => entry.id === itemId);
      if (
        !item ||
        item.canteenId !== cartCanteen.id ||
        item.isAvailable !== true
      ) {
        unavailableItemIds.push(itemId);
        continue;
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > MAX_CART_ITEM_QUANTITY) {
        return {
          ok: false,
          reason: `Item quantities must be between 1 and ${MAX_CART_ITEM_QUANTITY}.`,
          unavailableItemIds: [],
          isCanteenClosed: false,
        };
      }
    }

    if (unavailableItemIds.length > 0) {
      return {
        ok: false,
        reason:
          'Some items in your cart are currently unavailable. Remove them to continue.',
        unavailableItemIds,
        isCanteenClosed: false,
      };
    }

    return { ok: true };
  }, [cartCanteen, cartItems.length, state.quantities]);

  const placeOrder = useCallback(
    (paymentMethod: SamplePaymentMethod): PlaceOrderResult => {
      const validation = validateCartForCheckout();
      if (!validation.ok) {
        return { ok: false, reason: validation.reason };
      }

      if (!cartCanteen) {
        return { ok: false, reason: 'Selected canteen is unavailable.' };
      }

      const now = new Date();
      const timeLabel = formatOrderTime(now);
      const itemSnapshots: PlacedOrderItemSnapshot[] = cartItems.map(
        (entry) => ({
          menuItemId: entry.item.id,
          name: entry.item.name,
          unitPricePaise: entry.item.pricePaise,
          quantity: entry.quantity,
          lineTotalPaise: entry.lineTotalPaise,
          isVeg: entry.item.isVeg,
          visualVariant: entry.item.visualVariant,
        })
      );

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
          paymentMethod === 'UPI_PROTOTYPE'
            ? 'UPI (Prototype)'
            : 'Pay at Counter',
        status: 'PLACED',
        createdAtIso: now.toISOString(),
        createdAtLabel: timeLabel,
        statusUpdatedAtLabel: timeLabel,
      };

      dispatch({ type: 'PLACE_ORDER', order: newOrder });
      return { ok: true, order: newOrder };
    },
    [
      cartCanteen,
      cartItems,
      chargesPaise,
      state.orderSequence,
      subtotalPaise,
      totalItems,
      totalPaise,
      validateCartForCheckout,
    ]
  );

  const getOrderById = useCallback(
    (orderId: string) => state.orders.find((order) => order.id === orderId),
    [state.orders]
  );

  const advanceOrder = useCallback(
    (
      orderId: string,
      requestedStatus?: CanonicalOrderStatus
    ): OrderTransitionActionResult => {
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

  const cancelOrder = useCallback(
    (orderId: string, reason?: string): OrderTransitionActionResult => {
      const targetOrder = state.orders.find((order) => order.id === orderId);
      if (!targetOrder) {
        return { ok: false, reason: 'Order not found in current session.' };
      }

      const result = cancelOrderStatus(targetOrder.status);
      if (!result.ok) {
        return { ok: false, reason: result.reason };
      }

      dispatch({
        type: 'UPDATE_ORDER_STATUS',
        orderId,
        nextStatus: result.nextStatus,
        updatedAtLabel: formatOrderTime(new Date()),
        cancellationReason:
          reason?.trim() || 'Cancelled by student before preparation started',
      });

      return { ok: true, nextStatus: result.nextStatus };
    },
    [state.orders]
  );

  const simulateOrderRejection = useCallback(
    (orderId: string, reason?: string): OrderTransitionActionResult => {
      const targetOrder = state.orders.find((order) => order.id === orderId);
      if (!targetOrder) {
        return { ok: false, reason: 'Order not found in current session.' };
      }

      const result = rejectOrderStatus(targetOrder.status);
      if (!result.ok) {
        return { ok: false, reason: result.reason };
      }

      dispatch({
        type: 'UPDATE_ORDER_STATUS',
        orderId,
        nextStatus: result.nextStatus,
        updatedAtLabel: formatOrderTime(new Date()),
        rejectionReason:
          reason?.trim() || 'Rejected in prototype (item unavailable)',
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
      persistenceModeLabel: inMemoryCartPersistence.modeLabel,
      getItemQuantity,
      addItem,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
      validateCartForCheckout,
      placeOrder,
      getOrderById,
      advanceOrder,
      advanceOrderSimulation: advanceOrder,
      cancelOrder,
      simulateOrderRejection,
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
      validateCartForCheckout,
      placeOrder,
      getOrderById,
      advanceOrder,
      cancelOrder,
      simulateOrderRejection,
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

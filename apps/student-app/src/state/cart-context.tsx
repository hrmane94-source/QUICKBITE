import {
  advanceOrderStatus,
  cancelOrderStatus,
  canTransitionOrderStatus,
  type CanonicalOrderStatus,
  type Database,
  PAYMENT_STATUS_META,
  type PaymentMethod,
  type PaymentMethodServer,
  type PrototypeOrderStatus,
  rejectOrderStatus,
  type ServerPaymentStatus,
  type VerifyCashfreePaymentInput,
} from '@quickbite/shared';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { Alert, AppState, Platform } from 'react-native';

import {
  type FoodVisualVariant,
  SAMPLE_CAMPUSES,
  SAMPLE_CHARGES_PAISE,
  type SampleCampus,
  type SampleCanteen,
  type SampleMenuItem,
} from '@/data/sample-catalog';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  type CanteenRow,
  fetchCatalogSnapshot,
  mapCanteenRow,
  mapMenuItemRow,
  type MenuItemRow,
  normalizeVisualVariant,
} from '@/services/catalog-service';
import {
  type CreateCashfreeOrderResult,
  type EdgeServiceError,
  type GetPaymentStatusResult,
  invokeCreateCashfreeOrder,
  invokeGetPaymentStatus,
  invokeVerifyCashfreePayment,
  type VerifyCashfreePaymentResult,
} from '@/services/cashfree-service';
import { useAuth } from '@/state/auth-context';
import { cartPersistence } from '@/storage/cart-persistence';

export type { CanonicalOrderStatus, PrototypeOrderStatus };

export const MAX_CART_ITEM_QUANTITY = 10;

type OrderRow = Database['public']['Tables']['orders']['Row'];
type OrderItemRow = Database['public']['Tables']['order_items']['Row'];

interface JoinedOrderRow extends OrderRow {
  order_items?: OrderItemRow[] | null;
  canteens?: { name: string; location_label: string } | null;
  colleges?: { short_label: string } | null;
}

interface PlaceOrderRpcResponse {
  order: OrderRow;
  items: OrderItemRow[];
  canteen_name?: string;
  canteen_location?: string;
  campus_label?: string;
}

export interface CartLineItem {
  item: SampleMenuItem;
  quantity: number;
  lineTotalPaise: number;
}

export type SamplePaymentMethod = PaymentMethodServer;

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
  readonly orderNumber: string;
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
  readonly paymentStatus: ServerPaymentStatus;
  readonly paymentLabel: string;
  readonly activeCfOrderId?: string;
  readonly activeCfPaymentId?: string;
  readonly activePaymentSessionId?: string;
  readonly activeRazorpayOrderId?: string;
  readonly activeRazorpayPaymentId?: string;
  readonly paidAtIso?: string;
  readonly refundedAtIso?: string;
  readonly status: CanonicalOrderStatus;
  readonly createdAtIso: string;
  readonly createdAtLabel: string;
  readonly statusUpdatedAtLabel: string;
  readonly cancellationReason?: string;
  readonly rejectionReason?: string;
  readonly isLiveOrder: boolean;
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
  | {
      type: 'HYDRATE_CART';
      selectedCampusId: string;
      cartCanteenId: string | null;
      quantities: Record<string, number>;
    }
  | {
      type: 'RECONCILE_WITH_CATALOG';
      campuses: SampleCampus[];
      canteens: SampleCanteen[];
      menuItems: SampleMenuItem[];
      preferredCampusId?: string | null;
    }
  | { type: 'ADD_ITEM'; item: SampleMenuItem }
  | { type: 'REPLACE_CART_WITH_ITEM'; item: SampleMenuItem }
  | { type: 'INCREMENT_ITEM'; itemId: string }
  | { type: 'DECREMENT_ITEM'; itemId: string }
  | { type: 'REMOVE_ITEM'; itemId: string }
  | { type: 'CLEAR_CART' }
  | { type: 'SET_ORDERS'; orders: PlacedOrder[] }
  | { type: 'UPSERT_ORDER'; order: PlacedOrder }
  | { type: 'REMOVE_ORDER'; orderId: string }
  | { type: 'PLACE_ORDER'; order: PlacedOrder }
  | {
      type: 'UPDATE_ORDER_STATUS';
      orderId: string;
      nextStatus: CanonicalOrderStatus;
      updatedAtLabel: string;
      paymentStatus?: ServerPaymentStatus;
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

function generateIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatOrderTime(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function normalizeServerPaymentStatus(raw: string): ServerPaymentStatus {
  switch (raw) {
    case 'AUTHORIZED':
    case 'CAPTURED':
    case 'FAILED':
    case 'REFUNDED':
    case 'COLLECTED_AT_COUNTER':
    case 'CANCELLED':
      return raw;
    default:
      return 'PENDING';
  }
}

function normalizeServerPaymentMethod(raw: string): SamplePaymentMethod {
  if (raw === 'CASHFREE') return 'CASHFREE';
  if (raw === 'RAZORPAY') return 'RAZORPAY';
  return 'PAY_AT_COUNTER';
}

function normalizeOrderStatus(raw: string): CanonicalOrderStatus {
  switch (raw) {
    case 'PAYMENT_PENDING':
    case 'ACCEPTED':
    case 'PREPARING':
    case 'READY_FOR_PICKUP':
    case 'COMPLETED':
    case 'CANCELLED':
    case 'REJECTED':
      return raw;
    default:
      return 'PLACED';
  }
}

function mapDbOrderRowToPlacedOrder(
  row: JoinedOrderRow,
  canteensById: Map<string, SampleCanteen>,
  campusesById: Map<string, SampleCampus>,
  fallbackMeta?: {
    canteenName?: string;
    canteenLocation?: string;
    campusLabel?: string;
  }
): PlacedOrder {
  const canteen = canteensById.get(row.canteen_id);
  const campus = campusesById.get(row.college_id);
  const paymentMethod = normalizeServerPaymentMethod(row.payment_method);
  const paymentStatus = normalizeServerPaymentStatus(row.payment_status);

  const items: PlacedOrderItemSnapshot[] = (row.order_items ?? []).map(
    (oi) => ({
      menuItemId: oi.menu_item_id ?? oi.id,
      name: oi.item_name,
      unitPricePaise: Math.trunc(oi.unit_price_paise),
      quantity: Math.trunc(oi.quantity),
      lineTotalPaise: Math.trunc(oi.line_total_paise),
      isVeg: oi.is_veg,
      visualVariant: normalizeVisualVariant(oi.visual_variant),
    })
  );

  const totalItems = items.reduce((sum, entry) => sum + entry.quantity, 0);

  return {
    id: row.id,
    orderNumber: row.order_number,
    pickupToken: row.pickup_token,
    canteenId: row.canteen_id,
    canteenName:
      fallbackMeta?.canteenName ??
      row.canteens?.name ??
      canteen?.name ??
      'Campus Canteen',
    canteenLocation:
      fallbackMeta?.canteenLocation ??
      row.canteens?.location_label ??
      canteen?.locationLabel ??
      'Counter Pickup',
    campusLabel:
      fallbackMeta?.campusLabel ??
      row.colleges?.short_label ??
      campus?.shortLabel ??
      'Campus',
    estimatedPickupMinutes: row.estimated_pickup_minutes,
    items,
    totalItems,
    subtotalPaise: Math.trunc(row.subtotal_paise),
    chargesPaise: Math.trunc(row.charges_paise),
    totalPaise: Math.trunc(row.total_paise),
    paymentMethod,
    sharedPaymentType:
      paymentMethod === 'CASHFREE' || paymentMethod === 'RAZORPAY' ? 'upi' : 'cash',
    paymentStatus,
    paymentLabel: PAYMENT_STATUS_META[paymentStatus].label,
    activeCfOrderId: row.active_cf_order_id ?? undefined,
    activeCfPaymentId: row.active_cf_payment_id ?? undefined,
    activePaymentSessionId: row.active_payment_session_id ?? undefined,
    activeRazorpayOrderId: row.active_razorpay_order_id ?? undefined,
    activeRazorpayPaymentId: row.active_razorpay_payment_id ?? undefined,
    paidAtIso: row.paid_at ?? undefined,
    refundedAtIso: row.refunded_at ?? undefined,
    status: normalizeOrderStatus(row.status),
    createdAtIso: row.created_at,
    createdAtLabel: formatOrderTime(row.created_at),
    statusUpdatedAtLabel: formatOrderTime(row.updated_at || row.created_at),
    cancellationReason: row.cancellation_reason ?? undefined,
    rejectionReason: row.rejection_reason ?? undefined,
    isLiveOrder: true,
  };
}

function createInitialCartState(): CartState {
  const defaultCampusId = SAMPLE_CAMPUSES[0].id;
  const persisted = cartPersistence.load();

  if (!persisted) {
    return {
      selectedCampusId: defaultCampusId,
      cartCanteenId: null,
      quantities: {},
      orders: [],
      orderSequence: 1,
    };
  }

  const sanitizedQuantities: Record<string, number> = {};
  for (const [itemId, rawQty] of Object.entries(persisted.quantities)) {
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
  return {
    selectedCampusId: persisted.selectedCampusId || defaultCampusId,
    cartCanteenId: hasItems ? persisted.cartCanteenId : null,
    quantities: hasItems ? sanitizedQuantities : {},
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

    case 'HYDRATE_CART':
      return {
        ...state,
        selectedCampusId: action.selectedCampusId,
        cartCanteenId: action.cartCanteenId,
        quantities: action.quantities,
      };

    case 'RECONCILE_WITH_CATALOG': {
      const { campuses, canteens, menuItems, preferredCampusId } = action;
      const activeCampuses = campuses.filter((c) => c.isActive);

      let nextCampusId = state.selectedCampusId;
      const isPreferredValid =
        preferredCampusId &&
        campuses.some((c) => c.id === preferredCampusId && c.isActive);

      if (isPreferredValid && preferredCampusId) {
        nextCampusId = preferredCampusId;
      } else if (!campuses.some((c) => c.id === nextCampusId && c.isActive)) {
        nextCampusId =
          activeCampuses[0]?.id ?? campuses[0]?.id ?? state.selectedCampusId;
      }

      const menuById = new Map(menuItems.map((m) => [m.id, m]));
      const canteenById = new Map(canteens.map((c) => [c.id, c]));

      const sanitizedQuantities: Record<string, number> = {};
      for (const [itemId, qty] of Object.entries(state.quantities)) {
        const known = menuById.get(itemId);
        if (!known) continue;
        if (state.cartCanteenId && known.canteenId !== state.cartCanteenId) {
          continue;
        }
        sanitizedQuantities[itemId] = Math.min(
          Math.max(1, Math.trunc(qty)),
          MAX_CART_ITEM_QUANTITY
        );
      }

      const hasItems = Object.keys(sanitizedQuantities).length > 0;
      const validCanteenId =
        hasItems && state.cartCanteenId && canteenById.has(state.cartCanteenId)
          ? state.cartCanteenId
          : null;

      return {
        ...state,
        selectedCampusId: nextCampusId,
        cartCanteenId: validCanteenId,
        quantities: validCanteenId ? sanitizedQuantities : {},
      };
    }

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

    case 'SET_ORDERS':
      return {
        ...state,
        orders: action.orders,
      };

    case 'UPSERT_ORDER': {
      const exists = state.orders.some((o) => o.id === action.order.id);
      if (exists) {
        return {
          ...state,
          orders: state.orders.map((o) =>
            o.id === action.order.id ? action.order : o
          ),
        };
      }
      return {
        ...state,
        orders: [action.order, ...state.orders],
      };
    }

    case 'REMOVE_ORDER':
      return {
        ...state,
        orders: state.orders.filter((o) => o.id !== action.orderId),
      };

    case 'PLACE_ORDER': {
      const alreadyExists = state.orders.some((o) => o.id === action.order.id);
      return {
        ...state,
        cartCanteenId: null,
        quantities: {},
        orders: alreadyExists
          ? state.orders.map((o) =>
              o.id === action.order.id ? action.order : o
            )
          : [action.order, ...state.orders],
        orderSequence: state.orderSequence + 1,
      };
    }

    case 'UPDATE_ORDER_STATUS':
      return {
        ...state,
        orders: state.orders.map((order) => {
          if (order.id !== action.orderId) return order;
          const isCapturedPromotion =
            order.status === 'PAYMENT_PENDING' && action.nextStatus === 'PLACED';
          if (
            order.status !== action.nextStatus &&
            !isCapturedPromotion &&
            !canTransitionOrderStatus(order.status, action.nextStatus)
          ) {
            return order;
          }
          const nextPaymentStatus = action.paymentStatus ?? order.paymentStatus;
          return {
            ...order,
            status: action.nextStatus,
            paymentStatus: nextPaymentStatus,
            paymentLabel: PAYMENT_STATUS_META[nextPaymentStatus].label,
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

function generateDevOrderId(sequence: number, now: Date): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const seq = String(sequence).padStart(3, '0');
  const suffix = Math.floor(100 + Math.random() * 900);
  return `QB-${yy}${mm}${dd}-${seq}${suffix}`;
}

function generateDevPickupToken(canteenName: string, sequence: number): string {
  const cleanInitial = canteenName.trim().charAt(0).toUpperCase() || 'Q';
  const tokenNumber = 100 + sequence;
  return `${cleanInitial}-${tokenNumber}`;
}

interface CartContextValue {
  campuses: SampleCampus[];
  canteens: SampleCanteen[];
  menuItems: SampleMenuItem[];
  isCatalogLoading: boolean;
  catalogError: string | null;
  isLiveCatalog: boolean;
  refreshCatalog: () => Promise<void>;
  getCampusById: (campusId: string) => SampleCampus;
  getActiveCampuses: () => SampleCampus[];
  getCanteenById: (canteenId: string) => SampleCanteen | undefined;
  getCanteensForCampus: (campusId: string) => SampleCanteen[];
  getMenuItemsForCanteen: (canteenId: string) => SampleMenuItem[];
  selectedCampusId: string;
  setSelectedCampusId: (campusId: string) => void;
  cartCanteen: SampleCanteen | undefined;
  cartItems: CartLineItem[];
  totalItems: number;
  subtotalPaise: number;
  chargesPaise: number;
  totalPaise: number;
  orders: PlacedOrder[];
  isOrdersLoading: boolean;
  ordersError: string | null;
  refreshOrders: () => Promise<void>;
  persistenceModeLabel: string;
  getItemQuantity: (itemId: string) => number;
  addItem: (item: SampleMenuItem) => CartMutationResult;
  incrementItem: (itemId: string) => CartMutationResult;
  decrementItem: (itemId: string) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  validateCartForCheckout: () => CartValidationResult;
  placeOrder: (
    paymentMethod: SamplePaymentMethod,
    idempotencyKey?: string
  ) => Promise<PlaceOrderResult>;
  startCashfreeCheckout: (params: {
    idempotencyKey?: string;
    retryOrderId?: string;
    forceNewAttempt?: boolean;
  }) => Promise<CreateCashfreeOrderResult | EdgeServiceError>;
  verifyCashfreePayment: (
    input: VerifyCashfreePaymentInput
  ) => Promise<VerifyCashfreePaymentResult | EdgeServiceError>;
  syncPaymentStatus: (
    orderId: string
  ) => Promise<GetPaymentStatusResult | EdgeServiceError>;
  getOrderById: (orderId: string) => PlacedOrder | undefined;
  advanceOrder: (
    orderId: string,
    requestedStatus?: CanonicalOrderStatus
  ) => Promise<OrderTransitionActionResult>;
  advanceOrderSimulation: (
    orderId: string,
    requestedStatus?: CanonicalOrderStatus
  ) => Promise<OrderTransitionActionResult>;
  cancelOrder: (
    orderId: string,
    reason?: string
  ) => Promise<OrderTransitionActionResult>;
  simulateOrderRejection: (
    orderId: string,
    reason?: string
  ) => Promise<OrderTransitionActionResult>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const {
    user,
    isAuthenticated,
    selectedCollegeId,
    setSelectedCollegeId,
  } = useAuth();

  const [state, dispatch] = useReducer(
    cartReducer,
    undefined,
    createInitialCartState
  );

  const [campuses, setCampuses] = useState<SampleCampus[]>(
    !isSupabaseConfigured && __DEV__ ? SAMPLE_CAMPUSES : []
  );
  const [canteens, setCanteens] = useState<SampleCanteen[]>([]);
  const [menuItems, setMenuItems] = useState<SampleMenuItem[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [isLiveCatalog, setIsLiveCatalog] = useState<boolean>(
    isSupabaseConfigured
  );

  const [isOrdersLoading, setIsOrdersLoading] = useState<boolean>(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const isHydratedFromStorageRef = useRef(false);
  const hasReconciledCatalogRef = useRef(false);
  const prevAuthUserIdRef = useRef<string | null>(null);

  const campusesRef = useRef(campuses);
  const canteensRef = useRef(canteens);
  const menuItemsRef = useRef(menuItems);
  const selectedCollegeIdRef = useRef(selectedCollegeId);

  useEffect(() => {
    campusesRef.current = campuses;
  }, [campuses]);

  useEffect(() => {
    canteensRef.current = canteens;
  }, [canteens]);

  useEffect(() => {
    menuItemsRef.current = menuItems;
  }, [menuItems]);

  useEffect(() => {
    selectedCollegeIdRef.current = selectedCollegeId;
  }, [selectedCollegeId]);

  // Hydrate persisted cart from AsyncStorage on startup
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      const persisted = await cartPersistence.loadAsync();
      if (cancelled) return;
      isHydratedFromStorageRef.current = true;
      if (persisted) {
        dispatch({
          type: 'HYDRATE_CART',
          selectedCampusId: persisted.selectedCampusId,
          cartCanteenId: persisted.cartCanteenId,
          quantities: persisted.quantities,
        });
      }
      if (campusesRef.current.length > 0 || menuItemsRef.current.length > 0) {
        hasReconciledCatalogRef.current = true;
        dispatch({
          type: 'RECONCILE_WITH_CATALOG',
          campuses: campusesRef.current,
          canteens: canteensRef.current,
          menuItems: menuItemsRef.current,
          preferredCampusId: selectedCollegeIdRef.current,
        });
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshCatalog = useCallback(async () => {
    setIsCatalogLoading(true);
    setCatalogError(null);
    const res = await fetchCatalogSnapshot();
    if (res.ok) {
      setCampuses(res.data.campuses);
      setCanteens(res.data.canteens);
      setMenuItems(res.data.menuItems);
      setIsLiveCatalog(res.data.isLive);
      if (isHydratedFromStorageRef.current) {
        hasReconciledCatalogRef.current = true;
        dispatch({
          type: 'RECONCILE_WITH_CATALOG',
          campuses: res.data.campuses,
          canteens: res.data.canteens,
          menuItems: res.data.menuItems,
          preferredCampusId: selectedCollegeIdRef.current,
        });
      }
    } else {
      setCatalogError(res.error);
      setIsLiveCatalog(res.isLive);
    }
    setIsCatalogLoading(false);
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  // Sync cart selectedCampusId when authenticated profile college changes
  useEffect(() => {
    if (!selectedCollegeId) return;
    if (campuses.some((c) => c.id === selectedCollegeId && c.isActive)) {
      dispatch({ type: 'SET_CAMPUS', campusId: selectedCollegeId });
    }
  }, [campuses, selectedCollegeId]);

  // Persist cart changes to AsyncStorage once hydrated
  useEffect(() => {
    if (!isHydratedFromStorageRef.current) return;
    cartPersistence.save({
      selectedCampusId: state.selectedCampusId,
      cartCanteenId: state.cartCanteenId,
      quantities: state.quantities,
      updatedAtIso: new Date().toISOString(),
    });
  }, [state.selectedCampusId, state.cartCanteenId, state.quantities]);

  // Realtime subscription for live canteens & menu_items updates
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    const channelName = `student-catalog-realtime-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'canteens' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setCanteens((prev) => prev.filter((c) => c.id !== oldRow.id));
            }
            return;
          }

          const row = payload.new as CanteenRow;
          if (!row?.id) return;

          if (!row.is_active) {
            setCanteens((prev) => prev.filter((c) => c.id !== row.id));
            return;
          }

          const campusMap = new Map(campusesRef.current.map((c) => [c.id, c]));
          setCanteens((prev) => {
            const existing = prev.find((c) => c.id === row.id);
            const mapped = mapCanteenRow(
              row,
              campusMap,
              existing?.categories ?? ['All']
            );
            if (existing) {
              return prev.map((c) => (c.id === row.id ? mapped : c));
            }
            return [...prev, mapped];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              setMenuItems((prev) => prev.filter((m) => m.id !== oldRow.id));
            }
            return;
          }

          const row = payload.new as MenuItemRow;
          if (!row?.id) return;

          if (!row.is_active) {
            setMenuItems((prev) => prev.filter((m) => m.id !== row.id));
            return;
          }

          const mapped = mapMenuItemRow(row);
          setMenuItems((prev) => {
            const exists = prev.some((m) => m.id === mapped.id);
            if (exists) {
              return prev.map((m) => (m.id === mapped.id ? mapped : m));
            }
            return [...prev, mapped];
          });
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, []);

  const refreshOrders = useCallback(async () => {
    if (!isAuthenticated || !user || !isSupabaseConfigured || !supabase) {
      return;
    }

    setIsOrdersLoading(true);
    setOrdersError(null);

    const { data, error } = await supabase
      .from('orders')
      .select(
        '*, order_items(*), canteens(name, location_label), colleges(short_label)'
      )
      .eq('student_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      setOrdersError(error.message || 'Unable to load your orders.');
      setIsOrdersLoading(false);
      return;
    }

    const canteensById = new Map(canteensRef.current.map((c) => [c.id, c]));
    const campusesById = new Map(campusesRef.current.map((c) => [c.id, c]));
    const mapped = ((data ?? []) as unknown as JoinedOrderRow[]).map((row) =>
      mapDbOrderRowToPlacedOrder(row, canteensById, campusesById)
    );

    dispatch({ type: 'SET_ORDERS', orders: mapped });
    setIsOrdersLoading(false);
  }, [isAuthenticated, user]);

  // Load & subscribe to student's live orders; clear state cleanly on sign-out
  useEffect(() => {
    const currentUserId = user?.id ?? null;
    const prevUserId = prevAuthUserIdRef.current;
    prevAuthUserIdRef.current = currentUserId;

    if (!isAuthenticated || !currentUserId) {
      if (prevUserId !== null) {
        dispatch({ type: 'SET_ORDERS', orders: [] });
        dispatch({ type: 'CLEAR_CART' });
        cartPersistence.clear();
        setOrdersError(null);
      }
      return;
    }

    void refreshOrders();

    if (!isSupabaseConfigured || !supabase) return;

    const orderChannelName = `orders-student-${currentUserId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = supabase
      .channel(orderChannelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `student_id=eq.${currentUserId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string };
            if (oldRow?.id) {
              dispatch({ type: 'REMOVE_ORDER', orderId: oldRow.id });
            }
            return;
          }

          const newRow = payload.new as OrderRow;
          if (!newRow?.id) return;

          if (payload.eventType === 'INSERT') {
            void refreshOrders();
            return;
          }

          dispatch({
            type: 'UPDATE_ORDER_STATUS',
            orderId: newRow.id,
            nextStatus: normalizeOrderStatus(newRow.status),
            paymentStatus: normalizeServerPaymentStatus(newRow.payment_status),
            updatedAtLabel: formatOrderTime(
              newRow.updated_at || newRow.created_at
            ),
            cancellationReason: newRow.cancellation_reason ?? undefined,
            rejectionReason: newRow.rejection_reason ?? undefined,
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'payment_attempts',
          filter: `student_id=eq.${currentUserId}`,
        },
        () => {
          void refreshOrders();
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [isAuthenticated, refreshOrders, user?.id]);

  const campusesById = useMemo(
    () => new Map(campuses.map((c) => [c.id, c])),
    [campuses]
  );
  const canteensById = useMemo(
    () => new Map(canteens.map((c) => [c.id, c])),
    [canteens]
  );
  const menuItemsById = useMemo(
    () => new Map(menuItems.map((m) => [m.id, m])),
    [menuItems]
  );

  const getCampusById = useCallback(
    (campusId: string): SampleCampus => {
      return (
        campusesById.get(campusId) ??
        campuses[0] ?? {
          id: campusId || 'unknown',
          name: 'Campus',
          shortLabel: 'Campus',
          slug: 'campus',
          city: 'Maharashtra',
          state: 'Maharashtra',
          isActive: true,
        }
      );
    },
    [campuses, campusesById]
  );

  const getActiveCampuses = useCallback(
    () => campuses.filter((c) => c.isActive),
    [campuses]
  );

  const getCanteenById = useCallback(
    (canteenId: string) => canteensById.get(canteenId),
    [canteensById]
  );

  const getCanteensForCampus = useCallback(
    (campusId: string) => canteens.filter((c) => c.collegeId === campusId),
    [canteens]
  );

  const getMenuItemsForCanteen = useCallback(
    (canteenId: string) => menuItems.filter((m) => m.canteenId === canteenId),
    [menuItems]
  );

  const setSelectedCampusId = useCallback(
    (campusId: string) => {
      dispatch({ type: 'SET_CAMPUS', campusId });
      if (isAuthenticated && campusId !== selectedCollegeId) {
        setSelectedCollegeId(campusId);
      }
    },
    [isAuthenticated, selectedCollegeId, setSelectedCollegeId]
  );

  const addItem = useCallback(
    (item: SampleMenuItem): CartMutationResult => {
      if (!item.isAvailable) {
        const reason = `${item.name} is currently unavailable.`;
        showUserAlert('Item Unavailable', reason);
        return { ok: false, reason };
      }

      const canteen = canteensById.get(item.canteenId);
      if (!canteen || canteen.isOpen === false) {
        const reason =
          'This canteen is currently closed and cannot accept orders.';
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
          canteensById.get(state.cartCanteenId)?.name ?? 'your current canteen';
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
    [canteensById, state.cartCanteenId, state.quantities]
  );

  const incrementItem = useCallback(
    (itemId: string): CartMutationResult => {
      const item = menuItemsById.get(itemId);
      if (!item || !item.isAvailable) {
        const reason = 'This item is currently unavailable.';
        showUserAlert('Item Unavailable', reason);
        return { ok: false, reason };
      }

      const canteen = canteensById.get(item.canteenId);
      if (!canteen || canteen.isOpen === false) {
        const reason =
          'This canteen is currently closed and cannot accept orders.';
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
    [canteensById, menuItemsById, state.quantities]
  );

  const decrementItem = useCallback((itemId: string) => {
    dispatch({ type: 'DECREMENT_ITEM', itemId });
  }, []);

  const removeItem = useCallback((itemId: string) => {
    dispatch({ type: 'REMOVE_ITEM', itemId });
  }, []);

  const clearCart = useCallback(() => {
    dispatch({ type: 'CLEAR_CART' });
    cartPersistence.clear();
  }, []);

  const getItemQuantity = useCallback(
    (itemId: string) => state.quantities[itemId] ?? 0,
    [state.quantities]
  );

  const cartItems = useMemo<CartLineItem[]>(() => {
    return Object.entries(state.quantities)
      .map(([itemId, quantity]) => {
        const item = menuItemsById.get(itemId);
        if (!item || quantity <= 0) return null;
        return {
          item,
          quantity,
          lineTotalPaise: item.pricePaise * quantity,
        };
      })
      .filter((entry): entry is CartLineItem => entry !== null);
  }, [menuItemsById, state.quantities]);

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
    () =>
      state.cartCanteenId ? canteensById.get(state.cartCanteenId) : undefined,
    [canteensById, state.cartCanteenId]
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
          ? `${cartCanteen.name} is currently closed and cannot accept orders.`
          : 'Selected canteen is unavailable.',
        unavailableItemIds: [],
        isCanteenClosed: true,
      };
    }

    const unavailableItemIds: string[] = [];
    for (const [itemId, qty] of entries) {
      const item = menuItemsById.get(itemId);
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
  }, [cartCanteen, cartItems.length, menuItemsById, state.quantities]);

  const startCashfreeCheckout = useCallback(
    async ({
      idempotencyKey,
      retryOrderId,
      forceNewAttempt,
    }: {
      idempotencyKey?: string;
      retryOrderId?: string;
      forceNewAttempt?: boolean;
    }): Promise<CreateCashfreeOrderResult | EdgeServiceError> => {
      if (!isAuthenticated || !user) {
        return {
          ok: false,
          code: 'UNAUTHORIZED',
          message: 'Please sign in with your student account before checking out.',
        };
      }

      if (!retryOrderId) {
        const validation = validateCartForCheckout();
        if (!validation.ok) {
          return {
            ok: false,
            code: 'CART_INVALID',
            message: validation.reason,
          };
        }
        if (!cartCanteen) {
          return {
            ok: false,
            code: 'CANTEEN_UNAVAILABLE',
            message: 'Selected canteen is unavailable.',
          };
        }
        const rpcItems = cartItems.map((entry) => ({
          menuItemId: entry.item.id,
          quantity: entry.quantity,
        }));
        const res = await invokeCreateCashfreeOrder({
          canteenId: cartCanteen.id,
          items: rpcItems,
          idempotencyKey: idempotencyKey ?? generateIdempotencyKey(),
          forceNewAttempt,
        });
        if (res.ok) {
          void refreshOrders();
        }
        return res;
      }

      const res = await invokeCreateCashfreeOrder({
        retryOrderId,
        forceNewAttempt,
      });
      if (res.ok) {
        void refreshOrders();
      }
      return res;
    },
    [cartCanteen, cartItems, isAuthenticated, refreshOrders, user, validateCartForCheckout]
  );

  const verifyCashfreePayment = useCallback(
    async (
      input: VerifyCashfreePaymentInput
    ): Promise<VerifyCashfreePaymentResult | EdgeServiceError> => {
      const res = await invokeVerifyCashfreePayment(input);
      if (res.ok) {
        if (res.captured) {
          dispatch({ type: 'CLEAR_CART' });
          cartPersistence.clear();
        }
        await refreshOrders();
      }
      return res;
    },
    [refreshOrders]
  );

  const syncPaymentStatus = useCallback(
    async (
      orderId: string
    ): Promise<GetPaymentStatusResult | EdgeServiceError> => {
      const res = await invokeGetPaymentStatus(orderId);
      if (res.ok) {
        const statusStr = String(res.order.status ?? '');
        const payStr = String(res.order.payment_status ?? '');
        if (payStr === 'CAPTURED' || statusStr === 'PLACED') {
          dispatch({ type: 'CLEAR_CART' });
          cartPersistence.clear();
        }
        await refreshOrders();
      }
      return res;
    },
    [refreshOrders]
  );

  // Automatic foreground/reopen recovery for any PAYMENT_PENDING online orders
  const ordersRef = useRef(state.orders);
  useEffect(() => {
    ordersRef.current = state.orders;
  }, [state.orders]);

  useEffect(() => {
    if (!isAuthenticated || !isSupabaseConfigured) return;

    const reconcilePending = () => {
      const pendingOnline = ordersRef.current.filter(
        (o) =>
          o.isLiveOrder &&
          (o.paymentMethod === 'CASHFREE' || o.paymentMethod === 'RAZORPAY') &&
          o.status === 'PAYMENT_PENDING'
      );
      for (const order of pendingOnline) {
        void syncPaymentStatus(order.id);
      }
    };

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        reconcilePending();
      }
    });

    return () => {
      sub.remove();
    };
  }, [isAuthenticated, syncPaymentStatus]);

  const placeOrder = useCallback(
    async (
      paymentMethod: SamplePaymentMethod,
      idempotencyKey?: string
    ): Promise<PlaceOrderResult> => {
      if (paymentMethod !== 'PAY_AT_COUNTER') {
        return {
          ok: false,
          reason: 'Online orders must complete verified Cashfree checkout.',
        };
      }

      return {
        ok: false,
        reason:
          'Pay at Counter is disabled for the pilot. Please pay online via Cashfree.',
      };
    },
    []
  );

  const getOrderById = useCallback(
    (orderId: string) =>
      state.orders.find(
        (order) => order.id === orderId || order.orderNumber === orderId
      ),
    [state.orders]
  );

  const advanceOrder = useCallback(
    async (
      orderId: string,
      requestedStatus?: CanonicalOrderStatus
    ): Promise<OrderTransitionActionResult> => {
      const targetOrder = state.orders.find((order) => order.id === orderId);
      if (!targetOrder) {
        return { ok: false, reason: 'Order not found.' };
      }

      if (targetOrder.isLiveOrder || isAuthenticated || !__DEV__) {
        return {
          ok: false,
          reason:
            'Live order stages are updated exclusively by the canteen staff dashboard.',
        };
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
    [isAuthenticated, state.orders]
  );

  const cancelOrder = useCallback(
    async (
      orderId: string,
      reason?: string
    ): Promise<OrderTransitionActionResult> => {
      const targetOrder = state.orders.find((order) => order.id === orderId);
      if (!targetOrder) {
        return { ok: false, reason: 'Order not found.' };
      }

      const check = cancelOrderStatus(targetOrder.status);
      if (!check.ok) {
        return { ok: false, reason: check.reason };
      }

      const finalReason =
        reason?.trim() || 'Cancelled by student before preparation started';

      if (targetOrder.isLiveOrder) {
        if (!isSupabaseConfigured || !supabase || !isAuthenticated) {
          return {
            ok: false,
            reason: 'Sign in required to cancel a live order.',
          };
        }

        const { data: updatedRow, error } = await supabase.rpc(
          'transition_order_status',
          {
            p_order_id: orderId,
            p_target_status: 'CANCELLED',
            p_reason: finalReason,
          }
        );

        if (error) {
          return {
            ok: false,
            reason: error.message || 'Could not cancel this order.',
          };
        }

        dispatch({
          type: 'UPDATE_ORDER_STATUS',
          orderId,
          nextStatus: 'CANCELLED',
          paymentStatus: normalizeServerPaymentStatus(
            updatedRow?.payment_status ?? targetOrder.paymentStatus
          ),
          updatedAtLabel: formatOrderTime(
            updatedRow?.updated_at ?? new Date()
          ),
          cancellationReason:
            updatedRow?.cancellation_reason ?? finalReason,
        });

        return { ok: true, nextStatus: 'CANCELLED' };
      }

      if (!isAuthenticated && __DEV__) {
        dispatch({
          type: 'UPDATE_ORDER_STATUS',
          orderId,
          nextStatus: 'CANCELLED',
          paymentStatus: 'CANCELLED',
          updatedAtLabel: formatOrderTime(new Date()),
          cancellationReason: finalReason,
        });
        return { ok: true, nextStatus: 'CANCELLED' };
      }

      return {
        ok: false,
        reason: 'Unable to cancel order in current mode.',
      };
    },
    [isAuthenticated, state.orders]
  );

  const simulateOrderRejection = useCallback(
    async (
      orderId: string,
      reason?: string
    ): Promise<OrderTransitionActionResult> => {
      const targetOrder = state.orders.find((order) => order.id === orderId);
      if (!targetOrder) {
        return { ok: false, reason: 'Order not found.' };
      }

      if (targetOrder.isLiveOrder || isAuthenticated || !__DEV__) {
        return {
          ok: false,
          reason: 'Rejection simulation is unavailable for live orders.',
        };
      }

      const result = rejectOrderStatus(targetOrder.status);
      if (!result.ok) {
        return { ok: false, reason: result.reason };
      }

      dispatch({
        type: 'UPDATE_ORDER_STATUS',
        orderId,
        nextStatus: result.nextStatus,
        paymentStatus: 'CANCELLED',
        updatedAtLabel: formatOrderTime(new Date()),
        rejectionReason:
          reason?.trim() || 'Rejected in developer preview (item unavailable)',
      });

      return { ok: true, nextStatus: result.nextStatus };
    },
    [isAuthenticated, state.orders]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      campuses,
      canteens,
      menuItems,
      isCatalogLoading,
      catalogError,
      isLiveCatalog,
      refreshCatalog,
      getCampusById,
      getActiveCampuses,
      getCanteenById,
      getCanteensForCampus,
      getMenuItemsForCanteen,
      selectedCampusId: state.selectedCampusId,
      setSelectedCampusId,
      cartCanteen,
      cartItems,
      totalItems,
      subtotalPaise,
      chargesPaise,
      totalPaise,
      orders: state.orders,
      isOrdersLoading,
      ordersError,
      refreshOrders,
      persistenceModeLabel: cartPersistence.modeLabel,
      getItemQuantity,
      addItem,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
      validateCartForCheckout,
      placeOrder,
      startCashfreeCheckout,
      verifyCashfreePayment,
      syncPaymentStatus,
      getOrderById,
      advanceOrder,
      advanceOrderSimulation: advanceOrder,
      cancelOrder,
      simulateOrderRejection,
    }),
    [
      campuses,
      canteens,
      menuItems,
      isCatalogLoading,
      catalogError,
      isLiveCatalog,
      refreshCatalog,
      getCampusById,
      getActiveCampuses,
      getCanteenById,
      getCanteensForCampus,
      getMenuItemsForCanteen,
      state.selectedCampusId,
      setSelectedCampusId,
      cartCanteen,
      cartItems,
      totalItems,
      subtotalPaise,
      chargesPaise,
      totalPaise,
      state.orders,
      isOrdersLoading,
      ordersError,
      refreshOrders,
      getItemQuantity,
      addItem,
      incrementItem,
      decrementItem,
      removeItem,
      clearCart,
      validateCartForCheckout,
      placeOrder,
      startCashfreeCheckout,
      verifyCashfreePayment,
      syncPaymentStatus,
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

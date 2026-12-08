import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const CART_STORAGE_KEY = 'quickbite.student.cart.v1';
const isSSR = Platform.OS === 'web' && typeof window === 'undefined';

export interface PersistedCartSnapshot {
  readonly selectedCampusId: string;
  readonly cartCanteenId: string | null;
  readonly quantities: Record<string, number>;
  readonly updatedAtIso: string;
}

export interface CartPersistenceAdapter {
  readonly modeLabel: string;
  load(): PersistedCartSnapshot | null;
  loadAsync(): Promise<PersistedCartSnapshot | null>;
  save(snapshot: PersistedCartSnapshot): void;
  clear(): void;
}

function cloneSnapshot(snapshot: PersistedCartSnapshot): PersistedCartSnapshot {
  return {
    selectedCampusId: snapshot.selectedCampusId,
    cartCanteenId: snapshot.cartCanteenId,
    quantities: { ...snapshot.quantities },
    updatedAtIso: snapshot.updatedAtIso,
  };
}

function parseSnapshot(raw: string | null): PersistedCartSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.selectedCampusId !== 'string') return null;

    const cartCanteenId =
      typeof record.cartCanteenId === 'string'
        ? record.cartCanteenId
        : record.cartCanteenId === null
          ? null
          : null;

    const rawQuantities =
      record.quantities && typeof record.quantities === 'object'
        ? (record.quantities as Record<string, unknown>)
        : {};
    const quantities: Record<string, number> = {};
    for (const [key, val] of Object.entries(rawQuantities)) {
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        quantities[key] = Math.trunc(val);
      }
    }

    return {
      selectedCampusId: record.selectedCampusId,
      cartCanteenId,
      quantities,
      updatedAtIso:
        typeof record.updatedAtIso === 'string'
          ? record.updatedAtIso
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function readStorageValue(key: string): Promise<string | null> {
  if (isSSR) return null;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return AsyncStorage.getItem(key);
}

async function writeStorageValue(key: string, value: string): Promise<void> {
  if (isSSR) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
    return;
  }
  await AsyncStorage.setItem(key, value);
}

async function removeStorageValue(key: string): Promise<void> {
  if (isSSR) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(key);
    return;
  }
  await AsyncStorage.removeItem(key);
}

function createAsyncStorageCartPersistence(): CartPersistenceAdapter {
  let cachedSnapshot: PersistedCartSnapshot | null = null;

  if (!isSSR && Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    cachedSnapshot = parseSnapshot(window.localStorage.getItem(CART_STORAGE_KEY));
  }

  return {
    modeLabel: 'Saved locally on this device',

    load(): PersistedCartSnapshot | null {
      return cachedSnapshot ? cloneSnapshot(cachedSnapshot) : null;
    },

    async loadAsync(): Promise<PersistedCartSnapshot | null> {
      try {
        const raw = await readStorageValue(CART_STORAGE_KEY);
        const parsed = parseSnapshot(raw);
        cachedSnapshot = parsed ? cloneSnapshot(parsed) : null;
        return cachedSnapshot ? cloneSnapshot(cachedSnapshot) : null;
      } catch {
        return cachedSnapshot ? cloneSnapshot(cachedSnapshot) : null;
      }
    },

    save(snapshot: PersistedCartSnapshot): void {
      const cloned = cloneSnapshot(snapshot);
      cachedSnapshot = cloned;
      void writeStorageValue(CART_STORAGE_KEY, JSON.stringify(cloned)).catch(() => {
        // Ignore transient disk write failures; in-memory cache stays consistent.
      });
    },

    clear(): void {
      cachedSnapshot = null;
      void removeStorageValue(CART_STORAGE_KEY).catch(() => {
        // Ignore transient storage delete failures.
      });
    },
  };
}

export const cartPersistence: CartPersistenceAdapter =
  createAsyncStorageCartPersistence();

/** Backward-compatible export alias */
export const inMemoryCartPersistence: CartPersistenceAdapter = cartPersistence;

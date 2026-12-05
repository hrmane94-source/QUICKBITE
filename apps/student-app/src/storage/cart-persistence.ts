/**
 * S3 Cart Persistence Abstraction (`apps/student-app`)
 *
 * NOTE: No disk storage dependency (`@react-native-async-storage/async-storage`
 * or `expo-sqlite`) is installed in `apps/student-app` yet. This module
 * deliberately provides an in-memory session adapter so cart state management
 * is decoupled from storage mechanics without faking cross-restart disk
 * persistence.
 *
 * S5 Upgrade Path:
 * 1. Device persistence across app restarts: implement `CartPersistenceAdapter`
 *    backed by AsyncStorage (or MMKV / SQLite) and swap the exported adapter
 *    instance consumed by `CartProvider`.
 * 2. Cloud / multi-device sync: layer Supabase `cart_items` / `orders` sync on
 *    top of the adapter once authenticated student sessions and backend tables
 *    are wired in S5.
 */

export interface PersistedCartSnapshot {
  readonly selectedCampusId: string;
  readonly cartCanteenId: string | null;
  readonly quantities: Record<string, number>;
  readonly updatedAtIso: string;
}

export interface CartPersistenceAdapter {
  readonly modeLabel: string;
  load(): PersistedCartSnapshot | null;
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

function createInMemoryCartPersistence(): CartPersistenceAdapter {
  let currentSnapshot: PersistedCartSnapshot | null = null;

  return {
    modeLabel: 'In-memory session storage (disk persistence awaits S5)',

    load(): PersistedCartSnapshot | null {
      return currentSnapshot ? cloneSnapshot(currentSnapshot) : null;
    },

    save(snapshot: PersistedCartSnapshot): void {
      currentSnapshot = cloneSnapshot(snapshot);
    },

    clear(): void {
      currentSnapshot = null;
    },
  };
}

export const inMemoryCartPersistence: CartPersistenceAdapter =
  createInMemoryCartPersistence();

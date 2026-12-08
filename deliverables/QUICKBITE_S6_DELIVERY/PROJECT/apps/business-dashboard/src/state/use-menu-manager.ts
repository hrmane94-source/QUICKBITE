import type { Database } from '@quickbite/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

import { requireBusinessSupabaseClient, supabase } from '../lib/supabase';

export type CanteenRow = Database['public']['Tables']['canteens']['Row'];
export type MenuCategoryRow =
  Database['public']['Tables']['menu_categories']['Row'];
export type MenuItemRow = Database['public']['Tables']['menu_items']['Row'];

export interface MenuFeedback {
  kind: 'success' | 'error';
  message: string;
}

export interface CanteenSettingsInput {
  isOpen: boolean;
  operatingHours: string;
  closedNotice: string;
  estimatedPickupMinutes: number;
}

export interface MenuItemFormInput {
  name: string;
  description: string;
  categoryId: string;
  priceRupees: number;
  prepTimeMinutes: number;
  isVeg: boolean;
  isPopular: boolean;
  isAvailable: boolean;
  unavailableReason: string;
  visualVariant: string;
}

export const VISUAL_VARIANT_OPTIONS = [
  { value: 'vada-pav', label: 'Vada Pav / Street Snack' },
  { value: 'poha', label: 'Poha / Breakfast Bowl' },
  { value: 'masala-dosa', label: 'Masala Dosa / South Indian' },
  { value: 'samosa', label: 'Samosa / Savory Fry' },
  { value: 'sandwich', label: 'Grilled Sandwich' },
  { value: 'thali', label: 'Thali / Meal Plate' },
  { value: 'chai', label: 'Chai / Hot Beverage' },
  { value: 'coffee', label: 'Cold Coffee / Brew' },
  { value: 'dessert-placeholder', label: 'Dessert / General Dish' },
] as const;

export function parsePositiveIntegerRupees(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 10000) {
    return null;
  }
  return parsed;
}

export function paiseToWholeRupeesInput(paise: number): string {
  return String(Math.max(1, Math.round(paise / 100)));
}

export function useMenuManager(
  canteenId: string | null,
  onCanteenUpdated: (updated: CanteenRow) => void
) {
  const [categories, setCategories] = useState<MenuCategoryRow[]>([]);
  const [items, setItems] = useState<MenuItemRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingOutlet, setIsSavingOutlet] = useState(false);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [busyItemIds, setBusyItemIds] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<MenuFeedback | null>(null);

  const activeCanteenIdRef = useRef<string | null>(canteenId);
  activeCanteenIdRef.current = canteenId;

  const setItemBusy = useCallback((itemId: string, busy: boolean) => {
    setBusyItemIds((prev) => {
      if (busy) return { ...prev, [itemId]: true };
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }, []);

  const loadMenu = useCallback(async () => {
    if (!canteenId || !supabase) {
      setCategories([]);
      setItems([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const [catRes, itemRes] = await Promise.all([
        supabase
          .from('menu_categories')
          .select('*')
          .eq('canteen_id', canteenId)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('menu_items')
          .select('*')
          .eq('canteen_id', canteenId)
          .order('category', { ascending: true })
          .order('name', { ascending: true }),
      ]);

      if (activeCanteenIdRef.current !== canteenId) return;

      if (catRes.error) {
        setFeedback({
          kind: 'error',
          message: `Failed to load menu categories: ${catRes.error.message}`,
        });
      } else {
        setCategories(catRes.data ?? []);
      }

      if (itemRes.error) {
        setFeedback({
          kind: 'error',
          message: `Failed to load menu items: ${itemRes.error.message}`,
        });
      } else {
        setItems(itemRes.data ?? []);
      }
    } catch (err: unknown) {
      if (activeCanteenIdRef.current !== canteenId) return;
      setFeedback({
        kind: 'error',
        message:
          err instanceof Error ? err.message : 'Unexpected menu load error.',
      });
    } finally {
      if (activeCanteenIdRef.current === canteenId) {
        setIsLoading(false);
      }
    }
  }, [canteenId]);

  useEffect(() => {
    setFeedback(null);
    setBusyItemIds({});
    void loadMenu();
  }, [loadMenu]);

  const updateCanteenSettings = useCallback(
    async (input: CanteenSettingsInput): Promise<boolean> => {
      if (!canteenId) return false;

      if (
        !Number.isInteger(input.estimatedPickupMinutes) ||
        input.estimatedPickupMinutes < 1 ||
        input.estimatedPickupMinutes > 120
      ) {
        setFeedback({
          kind: 'error',
          message:
            'Estimated pickup time must be an integer between 1 and 120 minutes.',
        });
        return false;
      }

      setIsSavingOutlet(true);
      try {
        const client = requireBusinessSupabaseClient();
        const { data, error } = await client
          .from('canteens')
          .update({
            is_open: input.isOpen,
            operating_hours: input.operatingHours.trim() || null,
            closed_notice: input.closedNotice.trim() || null,
            estimated_pickup_minutes: input.estimatedPickupMinutes,
          })
          .eq('id', canteenId)
          .select('*')
          .single();

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Failed to update outlet settings: ${error.message}`,
          });
          return false;
        }

        if (data) {
          onCanteenUpdated(data);
        }

        setFeedback({
          kind: 'success',
          message: `Outlet settings saved (${input.isOpen ? 'Open for Orders' : 'Closed'}).`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected error updating outlet settings.',
        });
        return false;
      } finally {
        setIsSavingOutlet(false);
      }
    },
    [canteenId, onCanteenUpdated]
  );

  const createCategory = useCallback(
    async (name: string, sortOrder?: number): Promise<boolean> => {
      if (!canteenId) return false;
      const trimmedName = name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 50) {
        setFeedback({
          kind: 'error',
          message: 'Category name must be between 1 and 50 characters.',
        });
        return false;
      }

      const safeSortOrder =
        sortOrder !== undefined && Number.isInteger(sortOrder)
          ? sortOrder
          : categories.length + 1;

      setIsSavingCategory(true);
      try {
        const client = requireBusinessSupabaseClient();
        const { data, error } = await client
          .from('menu_categories')
          .insert({
            canteen_id: canteenId,
            name: trimmedName,
            sort_order: safeSortOrder,
            is_active: true,
          })
          .select('*')
          .single();

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Could not create category: ${error.message}`,
          });
          return false;
        }

        if (data) {
          setCategories((prev) =>
            [...prev, data].sort(
              (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)
            )
          );
        }

        setFeedback({
          kind: 'success',
          message: `Category "${trimmedName}" added.`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected error creating category.',
        });
        return false;
      } finally {
        setIsSavingCategory(false);
      }
    },
    [canteenId, categories.length]
  );

  const toggleCategoryActive = useCallback(
    async (categoryId: string, nextActive: boolean): Promise<boolean> => {
      if (!canteenId) return false;
      try {
        const client = requireBusinessSupabaseClient();
        const { data, error } = await client
          .from('menu_categories')
          .update({ is_active: nextActive })
          .eq('id', categoryId)
          .eq('canteen_id', canteenId)
          .select('*')
          .single();

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Could not update category: ${error.message}`,
          });
          return false;
        }

        if (data) {
          setCategories((prev) =>
            prev.map((cat) => (cat.id === data.id ? data : cat))
          );
        }

        setFeedback({
          kind: 'success',
          message: `Category "${data?.name ?? ''}" ${nextActive ? 'activated' : 'hidden'}.`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected error updating category.',
        });
        return false;
      }
    },
    [canteenId]
  );

  const createMenuItem = useCallback(
    async (input: MenuItemFormInput): Promise<boolean> => {
      if (!canteenId) return false;

      const trimmedName = input.name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 150) {
        setFeedback({
          kind: 'error',
          message: 'Item name must be between 1 and 150 characters.',
        });
        return false;
      }

      const categoryRow = categories.find((c) => c.id === input.categoryId);
      if (!categoryRow) {
        setFeedback({
          kind: 'error',
          message: 'Please select a valid menu category.',
        });
        return false;
      }

      if (!Number.isInteger(input.priceRupees) || input.priceRupees < 1) {
        setFeedback({
          kind: 'error',
          message: 'Price must be a whole rupee amount (at least ₹1).',
        });
        return false;
      }

      if (
        !Number.isInteger(input.prepTimeMinutes) ||
        input.prepTimeMinutes < 0 ||
        input.prepTimeMinutes > 120
      ) {
        setFeedback({
          kind: 'error',
          message: 'Prep time must be an integer between 0 and 120 minutes.',
        });
        return false;
      }

      const pricePaise = input.priceRupees * 100;

      setIsSavingItem(true);
      try {
        const client = requireBusinessSupabaseClient();
        const { data, error } = await client
          .from('menu_items')
          .insert({
            canteen_id: canteenId,
            category_id: categoryRow.id,
            category: categoryRow.name,
            name: trimmedName,
            description: input.description.trim() || null,
            price_paise: pricePaise,
            prep_time_minutes: input.prepTimeMinutes,
            is_veg: input.isVeg,
            is_popular: input.isPopular,
            is_available: input.isAvailable,
            is_active: true,
            unavailable_reason: input.isAvailable
              ? null
              : input.unavailableReason.trim() || 'Sold out at counter',
            visual_variant: input.visualVariant || 'dessert-placeholder',
          })
          .select('*')
          .single();

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Failed to add menu item: ${error.message}`,
          });
          return false;
        }

        if (data) {
          setItems((prev) =>
            [...prev, data].sort(
              (a, b) =>
                a.category.localeCompare(b.category) ||
                a.name.localeCompare(b.name)
            )
          );
        }

        setFeedback({
          kind: 'success',
          message: `Menu item "${trimmedName}" added at ₹${input.priceRupees}.`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected error creating menu item.',
        });
        return false;
      } finally {
        setIsSavingItem(false);
      }
    },
    [canteenId, categories]
  );

  const updateMenuItem = useCallback(
    async (itemId: string, input: MenuItemFormInput): Promise<boolean> => {
      if (!canteenId) return false;

      const trimmedName = input.name.trim();
      if (trimmedName.length < 1 || trimmedName.length > 150) {
        setFeedback({
          kind: 'error',
          message: 'Item name must be between 1 and 150 characters.',
        });
        return false;
      }

      const categoryRow = categories.find((c) => c.id === input.categoryId);
      if (!categoryRow) {
        setFeedback({
          kind: 'error',
          message: 'Please select a valid menu category.',
        });
        return false;
      }

      if (!Number.isInteger(input.priceRupees) || input.priceRupees < 1) {
        setFeedback({
          kind: 'error',
          message: 'Price must be a whole rupee amount (at least ₹1).',
        });
        return false;
      }

      if (
        !Number.isInteger(input.prepTimeMinutes) ||
        input.prepTimeMinutes < 0 ||
        input.prepTimeMinutes > 120
      ) {
        setFeedback({
          kind: 'error',
          message: 'Prep time must be an integer between 0 and 120 minutes.',
        });
        return false;
      }

      const pricePaise = input.priceRupees * 100;

      setItemBusy(itemId, true);
      try {
        const client = requireBusinessSupabaseClient();
        const { data, error } = await client
          .from('menu_items')
          .update({
            category_id: categoryRow.id,
            category: categoryRow.name,
            name: trimmedName,
            description: input.description.trim() || null,
            price_paise: pricePaise,
            prep_time_minutes: input.prepTimeMinutes,
            is_veg: input.isVeg,
            is_popular: input.isPopular,
            is_available: input.isAvailable,
            unavailable_reason: input.isAvailable
              ? null
              : input.unavailableReason.trim() || 'Sold out at counter',
            visual_variant: input.visualVariant || 'dessert-placeholder',
          })
          .eq('id', itemId)
          .eq('canteen_id', canteenId)
          .select('*')
          .single();

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Failed to update "${trimmedName}": ${error.message}`,
          });
          return false;
        }

        if (data) {
          setItems((prev) =>
            prev
              .map((item) => (item.id === data.id ? data : item))
              .sort(
                (a, b) =>
                  a.category.localeCompare(b.category) ||
                  a.name.localeCompare(b.name)
              )
          );
        }

        setFeedback({
          kind: 'success',
          message: `Updated "${trimmedName}". Changes are live in the Student App.`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected error updating menu item.',
        });
        return false;
      } finally {
        setItemBusy(itemId, false);
      }
    },
    [canteenId, categories, setItemBusy]
  );

  const toggleItemAvailability = useCallback(
    async (
      itemId: string,
      nextAvailable: boolean,
      unavailableReason?: string
    ): Promise<boolean> => {
      if (!canteenId) return false;
      const target = items.find((i) => i.id === itemId);
      if (!target) return false;

      setItemBusy(itemId, true);
      try {
        const client = requireBusinessSupabaseClient();
        const { data, error } = await client
          .from('menu_items')
          .update({
            is_available: nextAvailable,
            unavailable_reason: nextAvailable
              ? null
              : unavailableReason?.trim() || 'Sold out at counter',
          })
          .eq('id', itemId)
          .eq('canteen_id', canteenId)
          .select('*')
          .single();

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Failed to toggle availability for "${target.name}": ${error.message}`,
          });
          return false;
        }

        if (data) {
          setItems((prev) =>
            prev.map((item) => (item.id === data.id ? data : item))
          );
        }

        setFeedback({
          kind: 'success',
          message: `"${target.name}" marked ${nextAvailable ? 'Available' : 'Sold Out'}.`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected availability update error.',
        });
        return false;
      } finally {
        setItemBusy(itemId, false);
      }
    },
    [canteenId, items, setItemBusy]
  );

  const toggleItemActive = useCallback(
    async (itemId: string, nextActive: boolean): Promise<boolean> => {
      if (!canteenId) return false;
      const target = items.find((i) => i.id === itemId);
      if (!target) return false;

      setItemBusy(itemId, true);
      try {
        const client = requireBusinessSupabaseClient();
        const { data, error } = await client
          .from('menu_items')
          .update({ is_active: nextActive })
          .eq('id', itemId)
          .eq('canteen_id', canteenId)
          .select('*')
          .single();

        if (error) {
          setFeedback({
            kind: 'error',
            message: `Failed to ${nextActive ? 'restore' : 'archive'} "${target.name}": ${error.message}`,
          });
          return false;
        }

        if (data) {
          setItems((prev) =>
            prev.map((item) => (item.id === data.id ? data : item))
          );
        }

        setFeedback({
          kind: 'success',
          message: `"${target.name}" ${nextActive ? 'restored to menu' : 'archived from student menu'}.`,
        });
        return true;
      } catch (err: unknown) {
        setFeedback({
          kind: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unexpected menu archive error.',
        });
        return false;
      } finally {
        setItemBusy(itemId, false);
      }
    },
    [canteenId, items, setItemBusy]
  );

  const clearFeedback = useCallback(() => {
    setFeedback(null);
  }, []);

  return {
    categories,
    items,
    isLoading,
    isSavingOutlet,
    isSavingCategory,
    isSavingItem,
    busyItemIds,
    feedback,
    loadMenu,
    updateCanteenSettings,
    createCategory,
    toggleCategoryActive,
    createMenuItem,
    updateMenuItem,
    toggleItemAvailability,
    toggleItemActive,
    clearFeedback,
  };
}

import type { Database } from '@quickbite/shared';

import {
  type DishCategory,
  type FoodVisualVariant,
  type MenuCategory,
  SAMPLE_CAMPUSES,
  SAMPLE_CANTEENS,
  SAMPLE_MENU_ITEMS,
  type SampleCampus,
  type SampleCanteen,
  type SampleMenuItem,
} from '@/data/sample-catalog';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type CollegeRow = Database['public']['Tables']['colleges']['Row'];
export type CanteenRow = Database['public']['Tables']['canteens']['Row'];
export type MenuCategoryRow =
  Database['public']['Tables']['menu_categories']['Row'];
export type MenuItemRow = Database['public']['Tables']['menu_items']['Row'];

export interface CatalogSnapshot {
  readonly campuses: SampleCampus[];
  readonly canteens: SampleCanteen[];
  readonly menuItems: SampleMenuItem[];
  readonly isLive: boolean;
}

export type CatalogLoadResult =
  | { readonly ok: true; readonly data: CatalogSnapshot }
  | { readonly ok: false; readonly error: string; readonly isLive: boolean };

export type CollegesLoadResult =
  | { readonly ok: true; readonly data: SampleCampus[]; readonly isLive: boolean }
  | { readonly ok: false; readonly error: string; readonly isLive: boolean };

const KNOWN_VISUAL_VARIANTS: readonly FoodVisualVariant[] = [
  'vada-pav',
  'poha',
  'masala-dosa',
  'samosa',
  'thali',
  'chai',
  'coffee',
  'sandwich',
  'dessert-placeholder',
];

export function normalizeDishCategory(raw: string): DishCategory {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('breakfast')) return 'Breakfast';
  if (lower.includes('meal') || lower.includes('lunch') || lower.includes('thali')) {
    return 'Meals';
  }
  if (lower.includes('beverage') || lower.includes('drink') || lower.includes('chai') || lower.includes('coffee')) {
    return 'Beverages';
  }
  if (lower.includes('dessert') || lower.includes('sweet')) return 'Desserts';
  return 'Snacks';
}

export function normalizeVisualVariant(raw: string): FoodVisualVariant {
  const lower = raw.trim().toLowerCase() as FoodVisualVariant;
  if (KNOWN_VISUAL_VARIANTS.includes(lower)) {
    return lower;
  }
  return 'dessert-placeholder';
}

export function mapCollegeRow(row: CollegeRow): SampleCampus {
  return {
    id: row.id,
    name: row.name,
    shortLabel: row.short_label,
    slug: row.slug,
    city: row.city,
    state: row.state,
    isActive: row.is_active,
  };
}

export function buildCanteenCategories(
  canteenId: string,
  categoryRows: readonly MenuCategoryRow[],
  menuItems: readonly SampleMenuItem[]
): MenuCategory[] {
  const seen = new Set<DishCategory>();
  const ordered: DishCategory[] = [];

  const rowsForCanteen = categoryRows
    .filter((cat) => cat.canteen_id === canteenId && cat.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);

  for (const cat of rowsForCanteen) {
    const normalized = normalizeDishCategory(cat.name);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      ordered.push(normalized);
    }
  }

  for (const item of menuItems) {
    if (item.canteenId !== canteenId) continue;
    if (!seen.has(item.category)) {
      seen.add(item.category);
      ordered.push(item.category);
    }
  }

  return ['All', ...ordered];
}

export function mapCanteenRow(
  row: CanteenRow,
  campusById: Map<string, SampleCampus>,
  categories: MenuCategory[] = ['All']
): SampleCanteen {
  const campus = campusById.get(row.college_id);
  return {
    id: row.id,
    collegeId: row.college_id,
    name: row.name,
    description: row.description ?? undefined,
    campusLabel: campus?.shortLabel ?? 'Campus',
    locationLabel: row.location_label || campus?.shortLabel || 'Campus Counter',
    estimatedPickupMinutes: row.estimated_pickup_minutes,
    tagline: row.tagline || 'Fresh campus meals & snacks',
    isActive: row.is_active,
    isOpen: row.is_open,
    isPilot: row.is_pilot,
    onlinePaymentsEnabled: row.online_payments_enabled,
    counterPaymentsEnabled: row.counter_payments_enabled,
    operatingHours: row.operating_hours ?? undefined,
    closedNotice: row.closed_notice ?? undefined,
    categories,
  };
}

export function mapMenuItemRow(row: MenuItemRow): SampleMenuItem {
  return {
    id: row.id,
    canteenId: row.canteen_id,
    name: row.name,
    description: row.description ?? undefined,
    category: normalizeDishCategory(row.category),
    pricePaise: Math.trunc(row.price_paise),
    isAvailable: row.is_available && row.is_active,
    prepTimeMinutes: Math.trunc(row.prep_time_minutes),
    imageUrl: row.image_url ?? undefined,
    isVeg: row.is_veg,
    isPopular: row.is_popular,
    unavailableReason: row.unavailable_reason ?? undefined,
    visualVariant: normalizeVisualVariant(row.visual_variant),
  };
}

export async function fetchColleges(): Promise<CollegesLoadResult> {
  if (!isSupabaseConfigured || !supabase) {
    if (__DEV__) {
      return {
        ok: true,
        data: [...SAMPLE_CAMPUSES],
        isLive: false,
      };
    }
    return {
      ok: false,
      error:
        'Supabase is not configured. Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
      isLive: true,
    };
  }

  const { data, error } = await supabase
    .from('colleges')
    .select('*')
    .order('is_active', { ascending: false })
    .order('name', { ascending: true });

  if (error) {
    return {
      ok: false,
      error: error.message || 'Unable to load colleges from Supabase.',
      isLive: true,
    };
  }

  return {
    ok: true,
    data: (data ?? []).map(mapCollegeRow),
    isLive: true,
  };
}

export async function fetchCatalogSnapshot(): Promise<CatalogLoadResult> {
  if (!isSupabaseConfigured || !supabase) {
    if (__DEV__) {
      return {
        ok: true,
        data: {
          campuses: [...SAMPLE_CAMPUSES],
          canteens: [...SAMPLE_CANTEENS],
          menuItems: [...SAMPLE_MENU_ITEMS],
          isLive: false,
        },
        };
    }
    return {
      ok: false,
      error:
        'Supabase is not configured. Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
      isLive: true,
    };
  }

  const [collegesRes, canteensRes, categoriesRes, menuItemsRes] =
    await Promise.all([
      supabase
        .from('colleges')
        .select('*')
        .order('is_active', { ascending: false })
        .order('name', { ascending: true }),
      supabase
        .from('canteens')
        .select('*')
        .eq('is_active', true)
        .order('is_open', { ascending: false })
        .order('name', { ascending: true }),
      supabase
        .from('menu_categories')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('menu_items')
        .select('*')
        .eq('is_active', true)
        .order('is_popular', { ascending: false })
        .order('name', { ascending: true }),
    ]);

  const firstError =
    collegesRes.error ??
    canteensRes.error ??
    categoriesRes.error ??
    menuItemsRes.error;

  if (firstError) {
    return {
      ok: false,
      error: firstError.message || 'Unable to load live campus catalog.',
      isLive: true,
    };
  }

  const campuses = (collegesRes.data ?? []).map(mapCollegeRow);
  const campusById = new Map(campuses.map((c) => [c.id, c]));
  const categoryRows = categoriesRes.data ?? [];
  const menuItems = (menuItemsRes.data ?? []).map(mapMenuItemRow);

  const canteens = (canteensRes.data ?? []).map((row) =>
    mapCanteenRow(
      row,
      campusById,
      buildCanteenCategories(row.id, categoryRows, menuItems)
    )
  );

  return {
    ok: true,
    data: {
      campuses,
      canteens,
      menuItems,
      isLive: true,
    },
  };
}

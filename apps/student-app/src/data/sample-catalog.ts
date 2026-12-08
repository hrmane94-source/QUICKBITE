import type { Canteen, College, MenuItem } from '@quickbite/shared';

export type DishCategory =
  | 'Snacks'
  | 'Breakfast'
  | 'Meals'
  | 'Beverages'
  | 'Desserts';

export type MenuCategory = 'All' | DishCategory;

export const MENU_CATEGORIES: MenuCategory[] = [
  'All',
  'Snacks',
  'Breakfast',
  'Meals',
  'Beverages',
  'Desserts',
];

export type FoodVisualVariant =
  | 'vada-pav'
  | 'poha'
  | 'masala-dosa'
  | 'samosa'
  | 'thali'
  | 'chai'
  | 'coffee'
  | 'sandwich'
  | 'dessert-placeholder';

export interface SampleCampus extends College {
  shortLabel: string;
}

export interface SampleCanteen extends Canteen {
  campusLabel: string;
  locationLabel: string;
  estimatedPickupMinutes: number;
  tagline: string;
  isOpen: boolean;
  isPilot?: boolean;
  onlinePaymentsEnabled?: boolean;
  counterPaymentsEnabled?: boolean;
  operatingHours?: string;
  closedNotice?: string;
  categories: MenuCategory[];
}

export interface SampleMenuItem extends MenuItem {
  category: DishCategory;
  isVeg: boolean;
  isPopular?: boolean;
  unavailableReason?: string;
  visualVariant: FoodVisualVariant;
}

export const MAX_CART_ITEM_QUANTITY = 10;
export const SAMPLE_CHARGES_PAISE = 0;

export const SAMPLE_CAMPUSES: SampleCampus[] = [
  {
    id: '11111111-1111-4111-8111-111111111104',
    name: 'ADCET',
    shortLabel: 'ADCET',
    slug: 'adcet',
    city: 'Maharashtra',
    state: 'Maharashtra',
    isActive: true,
  },
];

export const SAMPLE_CANTEENS: SampleCanteen[] = [];
export const SAMPLE_MENU_ITEMS: SampleMenuItem[] = [];

export function formatOperatingHours(
  canteen: Pick<SampleCanteen, 'operatingHours'>
): string {
  const trimmed = canteen.operatingHours?.trim();
  return trimmed ? trimmed : 'Hours not yet published';
}

export function formatRupeesFromPaise(paise: number): string {
  const safePaise = Math.trunc(paise);
  const rupees = Math.floor(safePaise / 100);
  const remainder = Math.abs(safePaise % 100);
  if (remainder === 0) {
    return `₹${rupees}`;
  }
  return `₹${rupees}.${remainder.toString().padStart(2, '0')}`;
}

export function getCampusById(campusId: string): SampleCampus {
  return SAMPLE_CAMPUSES.find((c) => c.id === campusId) ?? SAMPLE_CAMPUSES[0];
}

export function getActiveCampuses(): SampleCampus[] {
  return SAMPLE_CAMPUSES.filter((c) => c.isActive);
}

export function getCanteenById(canteenId: string): SampleCanteen | undefined {
  return SAMPLE_CANTEENS.find((c) => c.id === canteenId);
}

export function getCanteensForCampus(campusId: string): SampleCanteen[] {
  return SAMPLE_CANTEENS.filter((c) => c.collegeId === campusId);
}

export function getMenuItemsForCanteen(canteenId: string): SampleMenuItem[] {
  return SAMPLE_MENU_ITEMS.filter((item) => item.canteenId === canteenId);
}

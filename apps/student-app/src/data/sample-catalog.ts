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

/**
 * Upper bound on quantity per menu item in a single sample cart.
 */
export const MAX_CART_ITEM_QUANTITY = 10;

/**
 * Sample platform/packaging charge in integer paise.
 * Kept at 0 paise until checkout breakdown is finalized in backend/payment milestones.
 */
export const SAMPLE_CHARGES_PAISE = 0;

export const SAMPLE_CAMPUSES: SampleCampus[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    name: 'COEP Tech — North Campus',
    shortLabel: 'North Campus',
    slug: 'coep-north-campus',
    city: 'Pune',
    state: 'Maharashtra',
    isActive: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    name: 'PICT — Main Academic Block',
    shortLabel: 'Main Block',
    slug: 'pict-main-block',
    city: 'Pune',
    state: 'Maharashtra',
    isActive: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    name: 'MIT-WPU — Kothrud Campus (Sample)',
    shortLabel: 'Kothrud Campus',
    slug: 'mit-wpu-kothrud',
    city: 'Pune',
    state: 'Maharashtra',
    isActive: false,
  },
];

export const SAMPLE_CANTEENS: SampleCanteen[] = [
  {
    id: '22222222-2222-4222-8222-222222222201',
    collegeId: '11111111-1111-4111-8111-111111111101',
    name: 'Canteen Corner',
    description: 'Fast campus snacks, hot breakfast plates, and chai near the North Gate.',
    campusLabel: 'North Campus',
    locationLabel: 'North Gate Courtyard • Ground Floor',
    estimatedPickupMinutes: 12,
    tagline: 'Quick snacks & hot plates',
    isActive: true,
    isOpen: true,
    operatingHours: '8:30 AM – 6:30 PM (Sample)',
    categories: MENU_CATEGORIES,
  },
  {
    id: '22222222-2222-4222-8222-222222222202',
    collegeId: '11111111-1111-4111-8111-111111111101',
    name: 'Chai & Chaat Hub',
    description: 'Crispy samosas, grilled sandwiches, and cutting chai between lectures.',
    campusLabel: 'North Campus',
    locationLabel: 'Library Annex • Stall 2',
    estimatedPickupMinutes: 8,
    tagline: 'Chai, samosas & toasties',
    isActive: true,
    isOpen: true,
    categories: ['All', 'Snacks', 'Beverages'],
  },
  {
    id: '22222222-2222-4222-8222-222222222204',
    collegeId: '11111111-1111-4111-8111-111111111101',
    name: 'Mechanical Wing Tuck Shop',
    description: 'Afternoon snacks, bun maska, and filter coffee beside the Mechanical Wing.',
    campusLabel: 'North Campus',
    locationLabel: 'Mechanical Block • East Arcade',
    estimatedPickupMinutes: 10,
    tagline: 'Bakery snacks & coffee',
    isActive: true,
    isOpen: false,
    operatingHours: '9:00 AM – 5:00 PM (Sample)',
    closedNotice: 'Closed for evening sample schedule — ordering unavailable.',
    categories: ['All', 'Snacks', 'Beverages'],
  },
  {
    id: '22222222-2222-4222-8222-222222222203',
    collegeId: '11111111-1111-4111-8111-111111111102',
    name: 'Quad Café & Meals',
    description: 'Freshly prepared dosas, mini thalis, and cold coffee for short breaks.',
    campusLabel: 'Main Block',
    locationLabel: 'Central Quad • Wing B',
    estimatedPickupMinutes: 15,
    tagline: 'South Indian & lunch bowls',
    isActive: true,
    isOpen: true,
    operatingHours: '8:00 AM – 7:00 PM (Sample)',
    categories: ['All', 'Breakfast', 'Meals', 'Beverages'],
  },
];

export const SAMPLE_MENU_ITEMS: SampleMenuItem[] = [
  {
    id: '33333333-3333-4333-8333-333333333301',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Vada Pav',
    description: "Mumbai's classic potato vada in a soft bun, with garlic & green chutney.",
    category: 'Snacks',
    pricePaise: 2500,
    isAvailable: true,
    prepTimeMinutes: 5,
    isVeg: true,
    isPopular: true,
    visualVariant: 'vada-pav',
  },
  {
    id: '33333333-3333-4333-8333-333333333302',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Poha',
    description: 'Light, flavourful flattened rice with roasted peanuts, sev, and lemon.',
    category: 'Breakfast',
    pricePaise: 4000,
    isAvailable: true,
    prepTimeMinutes: 6,
    isVeg: true,
    isPopular: true,
    visualVariant: 'poha',
  },
  {
    id: '33333333-3333-4333-8333-333333333303',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Masala Dosa',
    description: 'Crisp dosa filled with spiced potato masala, served with chutney and sambar.',
    category: 'Meals',
    pricePaise: 7000,
    isAvailable: true,
    prepTimeMinutes: 10,
    isVeg: true,
    isPopular: true,
    visualVariant: 'masala-dosa',
  },
  {
    id: '33333333-3333-4333-8333-333333333304',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Samosa Plate',
    description: 'Two crisp golden samosas served with tamarind and mint chutney.',
    category: 'Snacks',
    pricePaise: 3000,
    isAvailable: true,
    prepTimeMinutes: 5,
    isVeg: true,
    visualVariant: 'samosa',
  },
  {
    id: '33333333-3333-4333-8333-333333333313',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Bombay Grilled Sandwich',
    description: 'Toasted 3-layer vegetable sandwich with green mint chutney.',
    category: 'Breakfast',
    pricePaise: 5500,
    isAvailable: true,
    prepTimeMinutes: 7,
    isVeg: true,
    visualVariant: 'sandwich',
  },
  {
    id: '33333333-3333-4333-8333-333333333305',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Mini Veg Thali',
    description: 'Two chapatis, seasonal sabzi, dal, steamed rice, and fresh salad.',
    category: 'Meals',
    pricePaise: 9500,
    isAvailable: true,
    prepTimeMinutes: 12,
    isVeg: true,
    visualVariant: 'thali',
  },
  {
    id: '33333333-3333-4333-8333-333333333306',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Cutting Chai',
    description: 'Freshly brewed ginger-cardamom campus chai.',
    category: 'Beverages',
    pricePaise: 1500,
    isAvailable: true,
    prepTimeMinutes: 3,
    isVeg: true,
    visualVariant: 'chai',
  },
  {
    id: '33333333-3333-4333-8333-333333333307',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Cold Coffee',
    description: 'Chilled blended coffee topped with light cocoa dust.',
    category: 'Beverages',
    pricePaise: 4500,
    isAvailable: true,
    prepTimeMinutes: 4,
    isVeg: true,
    visualVariant: 'coffee',
  },
  {
    id: '33333333-3333-4333-8333-333333333314',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Gulab Jamun (2 pcs)',
    description: 'Warm cardamom-scented khoya dumplings in rose sugar syrup.',
    category: 'Desserts',
    pricePaise: 3500,
    isAvailable: true,
    prepTimeMinutes: 3,
    isVeg: true,
    visualVariant: 'dessert-placeholder',
  },
  {
    id: '33333333-3333-4333-8333-333333333315',
    canteenId: '22222222-2222-4222-8222-222222222201',
    name: 'Kanda Bhaji Plate',
    description: 'Crispy onion fritters served hot with green chutney.',
    category: 'Snacks',
    pricePaise: 3500,
    isAvailable: false,
    unavailableReason: 'Sold out for this sample break',
    prepTimeMinutes: 8,
    isVeg: true,
    visualVariant: 'samosa',
  },
  // Chai & Chaat Hub
  {
    id: '33333333-3333-4333-8333-333333333308',
    canteenId: '22222222-2222-4222-8222-222222222202',
    name: 'Bombay Grilled Sandwich',
    description: 'Toasted 3-layer vegetable sandwich with green mint chutney.',
    category: 'Snacks',
    pricePaise: 5500,
    isAvailable: true,
    prepTimeMinutes: 7,
    isVeg: true,
    isPopular: true,
    visualVariant: 'sandwich',
  },
  {
    id: '33333333-3333-4333-8333-333333333309',
    canteenId: '22222222-2222-4222-8222-222222222202',
    name: 'Masala Chai',
    description: 'Steaming spiced tea brewed fresh for short lecture breaks.',
    category: 'Beverages',
    pricePaise: 2000,
    isAvailable: true,
    prepTimeMinutes: 3,
    isVeg: true,
    visualVariant: 'chai',
  },
  // Mechanical Wing Tuck Shop (Closed sample canteen on North Campus)
  {
    id: '33333333-3333-4333-8333-333333333316',
    canteenId: '22222222-2222-4222-8222-222222222204',
    name: 'Veg Puff & Chai Combo',
    description: 'Flaky spiced veg puff paired with hot ginger tea.',
    category: 'Snacks',
    pricePaise: 3500,
    isAvailable: true,
    prepTimeMinutes: 5,
    isVeg: true,
    isPopular: true,
    visualVariant: 'samosa',
  },
  {
    id: '33333333-3333-4333-8333-333333333317',
    canteenId: '22222222-2222-4222-8222-222222222204',
    name: 'Campus Cold Brew',
    description: 'Chilled black coffee lightly sweetened over ice.',
    category: 'Beverages',
    pricePaise: 4500,
    isAvailable: true,
    prepTimeMinutes: 4,
    isVeg: true,
    visualVariant: 'coffee',
  },
  // Quad Cafe & Meals (Main Block)
  {
    id: '33333333-3333-4333-8333-333333333310',
    canteenId: '22222222-2222-4222-8222-222222222203',
    name: 'Masala Dosa',
    description: 'Golden crisp dosa with spiced potato filling and coconut chutney.',
    category: 'Meals',
    pricePaise: 7000,
    isAvailable: true,
    prepTimeMinutes: 10,
    isVeg: true,
    isPopular: true,
    visualVariant: 'masala-dosa',
  },
  {
    id: '33333333-3333-4333-8333-333333333311',
    canteenId: '22222222-2222-4222-8222-222222222203',
    name: 'Kanda Poha',
    description: 'Warm flattened rice tossed with onions, curry leaves, and sev.',
    category: 'Breakfast',
    pricePaise: 3500,
    isAvailable: true,
    prepTimeMinutes: 6,
    isVeg: true,
    isPopular: true,
    visualVariant: 'poha',
  },
  {
    id: '33333333-3333-4333-8333-333333333312',
    canteenId: '22222222-2222-4222-8222-222222222203',
    name: 'Iced Filter Coffee',
    description: 'South Indian decoction poured over chilled milk and ice.',
    category: 'Beverages',
    pricePaise: 4000,
    isAvailable: true,
    prepTimeMinutes: 4,
    isVeg: true,
    visualVariant: 'coffee',
  },
];

export function formatOperatingHours(
  canteen: Pick<SampleCanteen, 'operatingHours'>
): string {
  const trimmed = canteen.operatingHours?.trim();
  return trimmed ? trimmed : 'Hours unavailable (sample)';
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

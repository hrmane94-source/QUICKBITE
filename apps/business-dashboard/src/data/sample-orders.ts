import type { PaymentMethod, PrototypeOrderStatus } from '@quickbite/shared';

export interface DashboardOrderItem {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
  readonly unitPricePaise: number;
  readonly lineTotalPaise: number;
}

export interface DashboardOrder {
  readonly id: string;
  readonly pickupToken: string;
  readonly canteenId: string;
  readonly canteenName: string;
  readonly customerLabel: string;
  readonly items: readonly DashboardOrderItem[];
  readonly subtotalPaise: number;
  readonly chargesPaise: number;
  readonly totalPaise: number;
  readonly paymentMethodLabel: 'Pay at Counter' | 'UPI (Prototype)';
  readonly sharedPaymentType: PaymentMethod;
  readonly status: PrototypeOrderStatus;
  readonly createdAtLabel: string;
  readonly createdAtIso: string;
}

export const INITIAL_DASHBOARD_ORDERS: DashboardOrder[] = [
  {
    id: 'QB-261204-001412',
    pickupToken: 'C-105',
    canteenId: '22222222-2222-4222-8222-222222222201',
    canteenName: 'Canteen Corner',
    customerLabel: 'Student Order #5',
    items: [
      {
        id: '33333333-3333-4333-8333-333333333301',
        name: 'Vada Pav',
        quantity: 2,
        unitPricePaise: 2500,
        lineTotalPaise: 5000,
      },
      {
        id: '33333333-3333-4333-8333-333333333306',
        name: 'Cutting Chai',
        quantity: 2,
        unitPricePaise: 1500,
        lineTotalPaise: 3000,
      },
    ],
    subtotalPaise: 8000,
    chargesPaise: 0,
    totalPaise: 8000,
    paymentMethodLabel: 'UPI (Prototype)',
    sharedPaymentType: 'upi',
    status: 'CONFIRMED',
    createdAtLabel: '12:46 PM',
    createdAtIso: '2026-12-04T07:16:00.000Z',
  },
  {
    id: 'QB-261204-001389',
    pickupToken: 'C-104',
    canteenId: '22222222-2222-4222-8222-222222222201',
    canteenName: 'Canteen Corner',
    customerLabel: 'Student Order #4',
    items: [
      {
        id: '33333333-3333-4333-8333-333333333303',
        name: 'Masala Dosa',
        quantity: 1,
        unitPricePaise: 7000,
        lineTotalPaise: 7000,
      },
      {
        id: '33333333-3333-4333-8333-333333333307',
        name: 'Cold Coffee',
        quantity: 1,
        unitPricePaise: 4500,
        lineTotalPaise: 4500,
      },
    ],
    subtotalPaise: 11500,
    chargesPaise: 0,
    totalPaise: 11500,
    paymentMethodLabel: 'Pay at Counter',
    sharedPaymentType: 'cash',
    status: 'CONFIRMED',
    createdAtLabel: '12:44 PM',
    createdAtIso: '2026-12-04T07:14:00.000Z',
  },
  {
    id: 'QB-261204-001351',
    pickupToken: 'C-103',
    canteenId: '22222222-2222-4222-8222-222222222201',
    canteenName: 'Canteen Corner',
    customerLabel: 'Student Order #3',
    items: [
      {
        id: '33333333-3333-4333-8333-333333333302',
        name: 'Poha',
        quantity: 2,
        unitPricePaise: 4000,
        lineTotalPaise: 8000,
      },
      {
        id: '33333333-3333-4333-8333-333333333304',
        name: 'Samosa Plate',
        quantity: 1,
        unitPricePaise: 3000,
        lineTotalPaise: 3000,
      },
    ],
    subtotalPaise: 11000,
    chargesPaise: 0,
    totalPaise: 11000,
    paymentMethodLabel: 'UPI (Prototype)',
    sharedPaymentType: 'upi',
    status: 'ACCEPTED',
    createdAtLabel: '12:41 PM',
    createdAtIso: '2026-12-04T07:11:00.000Z',
  },
  {
    id: 'QB-261204-001318',
    pickupToken: 'C-102',
    canteenId: '22222222-2222-4222-8222-222222222201',
    canteenName: 'Canteen Corner',
    customerLabel: 'Student Order #2',
    items: [
      {
        id: '33333333-3333-4333-8333-333333333305',
        name: 'Mini Veg Thali',
        quantity: 1,
        unitPricePaise: 9500,
        lineTotalPaise: 9500,
      },
    ],
    subtotalPaise: 9500,
    chargesPaise: 0,
    totalPaise: 9500,
    paymentMethodLabel: 'Pay at Counter',
    sharedPaymentType: 'cash',
    status: 'PREPARING',
    createdAtLabel: '12:38 PM',
    createdAtIso: '2026-12-04T07:08:00.000Z',
  },
  {
    id: 'QB-261204-001274',
    pickupToken: 'C-101',
    canteenId: '22222222-2222-4222-8222-222222222201',
    canteenName: 'Canteen Corner',
    customerLabel: 'Student Order #1',
    items: [
      {
        id: '33333333-3333-4333-8333-333333333313',
        name: 'Bombay Grilled Sandwich',
        quantity: 1,
        unitPricePaise: 5500,
        lineTotalPaise: 5500,
      },
      {
        id: '33333333-3333-4333-8333-333333333306',
        name: 'Cutting Chai',
        quantity: 1,
        unitPricePaise: 1500,
        lineTotalPaise: 1500,
      },
    ],
    subtotalPaise: 7000,
    chargesPaise: 0,
    totalPaise: 7000,
    paymentMethodLabel: 'UPI (Prototype)',
    sharedPaymentType: 'upi',
    status: 'READY_FOR_PICKUP',
    createdAtLabel: '12:33 PM',
    createdAtIso: '2026-12-04T07:03:00.000Z',
  },
  {
    id: 'QB-261204-001190',
    pickupToken: 'C-100',
    canteenId: '22222222-2222-4222-8222-222222222201',
    canteenName: 'Canteen Corner',
    customerLabel: 'Student Order #0',
    items: [
      {
        id: '33333333-3333-4333-8333-333333333301',
        name: 'Vada Pav',
        quantity: 1,
        unitPricePaise: 2500,
        lineTotalPaise: 2500,
      },
      {
        id: '33333333-3333-4333-8333-333333333302',
        name: 'Poha',
        quantity: 1,
        unitPricePaise: 4000,
        lineTotalPaise: 4000,
      },
    ],
    subtotalPaise: 6500,
    chargesPaise: 0,
    totalPaise: 6500,
    paymentMethodLabel: 'Pay at Counter',
    sharedPaymentType: 'cash',
    status: 'COMPLETED',
    createdAtLabel: '12:22 PM',
    createdAtIso: '2026-12-04T06:52:00.000Z',
  },
];

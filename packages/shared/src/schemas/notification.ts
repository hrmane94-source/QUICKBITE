import { z } from 'zod';
import { isoTimestampSchema, uuidSchema } from './common';

export const NOTIFICATION_TYPES = [
  'ORDER_PLACED',
  'ORDER_ACCEPTED',
  'ORDER_PREPARING',
  'ORDER_READY',
  'ORDER_COMPLETED',
  'ORDER_CANCELLED',
  'ORDER_REJECTED',
  'GENERAL',
  'PROMOTIONAL',
] as const;

export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const studentNotificationSchema = z.object({
  id: uuidSchema,
  title: z.string().min(1).max(120),
  message: z.string().min(1).max(400),
  type: notificationTypeSchema,
  createdAt: isoTimestampSchema,
  isRead: z.boolean().default(false),
  relatedOrderId: z.string().min(1).max(80).optional(),
  actionRoute: z.string().min(1).max(160).optional(),
  isSample: z.boolean().optional(),
});

export type StudentNotification = z.infer<typeof studentNotificationSchema>;

export const notificationPreferencesSchema = z.object({
  orderPlaced: z.boolean().default(true),
  orderAccepted: z.boolean().default(true),
  orderPreparing: z.boolean().default(true),
  orderReady: z.boolean().default(true),
  orderCompleted: z.boolean().default(true),
  orderCancelledOrRejected: z.boolean().default(true),
  generalAnnouncements: z.boolean().default(true),
  promotionalOffers: z.boolean().default(false),
});

export type NotificationPreferences = z.infer<
  typeof notificationPreferencesSchema
>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  orderPlaced: true,
  orderAccepted: true,
  orderPreparing: true,
  orderReady: true,
  orderCompleted: true,
  orderCancelledOrRejected: true,
  generalAnnouncements: true,
  promotionalOffers: false,
};

export type NotificationPreferenceKey = keyof NotificationPreferences;

export function isOrderNotificationType(type: NotificationType): boolean {
  return type.startsWith('ORDER_');
}

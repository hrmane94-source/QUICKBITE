import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  notificationPreferencesSchema,
  studentNotificationSchema,
  type NotificationPreferences,
  type StudentNotification,
} from '@quickbite/shared';

export type NotificationServiceResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string };

export interface ListNotificationsOptions {
  readonly simulateError?: boolean;
}

export interface StudentNotificationService {
  listNotifications(
    options?: ListNotificationsOptions
  ): Promise<NotificationServiceResult<readonly StudentNotification[]>>;
  markAsRead(id: string): Promise<NotificationServiceResult<void>>;
  markAllAsRead(): Promise<NotificationServiceResult<void>>;
  getPreferences(): Promise<NotificationServiceResult<NotificationPreferences>>;
  updatePreferences(
    prefs: NotificationPreferences
  ): Promise<NotificationServiceResult<NotificationPreferences>>;
  clearReadNotifications(): Promise<NotificationServiceResult<void>>;
  clearAllNotifications(): Promise<NotificationServiceResult<void>>;
  restoreSampleNotifications(): Promise<
    NotificationServiceResult<readonly StudentNotification[]>
  >;
  resetPreferences(): Promise<NotificationServiceResult<NotificationPreferences>>;
}

function buildTodayIso(minutesAgo: number, now: Date): string {
  const startOfTodayMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    1
  ).getTime();
  const targetMs = Math.max(startOfTodayMs, now.getTime() - minutesAgo * 60_000);
  return new Date(targetMs).toISOString();
}

function buildPastDayIso(
  daysAgo: number,
  hour: number,
  minute: number,
  now: Date
): string {
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysAgo,
    hour,
    minute,
    0
  ).toISOString();
}

/**
 * Generates validated sample notifications anchored to the current local calendar
 * day so Today, Yesterday, and Earlier buckets are always populated for QA.
 */
export function createSampleNotifications(
  referenceDate: Date = new Date()
): StudentNotification[] {
  const fixtures: StudentNotification[] = [
    {
      id: '11111111-1111-4111-8111-111111111001',
      title: '[Sample] Order ready for pickup',
      message:
        'Sample preview: Your mock counter token is ready at Main Campus Canteen. Tap to open active session order tracking.',
      type: 'ORDER_READY',
      createdAt: buildTodayIso(12, referenceDate),
      isRead: false,
      actionRoute: '/order-tracking',
      isSample: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111002',
      title: '[Sample] Kitchen started preparing',
      message:
        'Sample preview: Kitchen status moved to Preparing. Real-time canteen updates will connect in milestone S5.',
      type: 'ORDER_PREPARING',
      createdAt: buildTodayIso(42, referenceDate),
      isRead: false,
      actionRoute: '/(tabs)/orders',
      isSample: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111003',
      title: '[Sample] Campus canteen schedule notice',
      message:
        'Sample campus notice: Evening snack counters remain open until 8:30 PM during exam week.',
      type: 'GENERAL',
      createdAt: buildTodayIso(95, referenceDate),
      isRead: true,
      actionRoute: '/(tabs)',
      isSample: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111004',
      title: '[Sample] Order accepted by counter',
      message:
        'Sample preview: Canteen counter accepted your simulated pickup order and assigned a queue slot.',
      type: 'ORDER_ACCEPTED',
      createdAt: buildTodayIso(150, referenceDate),
      isRead: false,
      actionRoute: '/(tabs)/orders',
      isSample: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111005',
      title: '[Sample] Order completed (archived)',
      message:
        'Sample preview referencing expired order QB-SAMPLE-EXPIRED-404. Tap to verify safe missing-order handling.',
      type: 'ORDER_COMPLETED',
      createdAt: buildPastDayIso(1, 16, 20, referenceDate),
      isRead: false,
      relatedOrderId: 'QB-SAMPLE-EXPIRED-404',
      actionRoute: '/order-tracking?orderId=QB-SAMPLE-EXPIRED-404',
      isSample: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111006',
      title: '[Sample] Order placed confirmation',
      message:
        'Sample preview: Your prototype pickup order was recorded in local session memory.',
      type: 'ORDER_PLACED',
      createdAt: buildPastDayIso(1, 12, 45, referenceDate),
      isRead: true,
      actionRoute: '/(tabs)/orders',
      isSample: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111007',
      title: '[Sample] Break-hour combo preview',
      message:
        'Sample promotional alert: Masala chai & samosa combo preview. Promotional alerts are off by default in preferences.',
      type: 'PROMOTIONAL',
      createdAt: buildPastDayIso(1, 9, 30, referenceDate),
      isRead: true,
      actionRoute: '/(tabs)',
      isSample: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111008',
      title: '[Sample] Order cancelled',
      message:
        'Sample preview: Simulated order QB-SAMPLE-EXPIRED-404 was cancelled before preparation started.',
      type: 'ORDER_CANCELLED',
      createdAt: buildPastDayIso(3, 15, 10, referenceDate),
      isRead: true,
      relatedOrderId: 'QB-SAMPLE-EXPIRED-404',
      actionRoute: '/order-tracking?orderId=QB-SAMPLE-EXPIRED-404',
      isSample: true,
    },
    {
      id: '11111111-1111-4111-8111-111111111009',
      title: '[Sample] Order rejected (item unavailable)',
      message:
        'Sample preview: Counter declined a simulated order prior to acceptance because an item ran out.',
      type: 'ORDER_REJECTED',
      createdAt: buildPastDayIso(5, 11, 5, referenceDate),
      isRead: true,
      actionRoute: '/(tabs)/orders',
      isSample: true,
    },
  ];

  return fixtures.map((item) => studentNotificationSchema.parse(item));
}

function sortNewestFirst(
  items: readonly StudentNotification[]
): StudentNotification[] {
  return [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * In-memory S4 prototype service implementing `StudentNotificationService`.
 * Replaceable with a Supabase-backed implementation in S5 without changing UI/context contracts.
 */
export function createPrototypeNotificationService(): StudentNotificationService {
  let notifications: StudentNotification[] = sortNewestFirst(
    createSampleNotifications()
  );
  let preferences: NotificationPreferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
  };

  return {
    async listNotifications(options?: ListNotificationsOptions) {
      if (options?.simulateError) {
        return {
          ok: false,
          error:
            'Unable to refresh sample notifications right now. Showing last local session alerts.',
        };
      }
      return {
        ok: true,
        data: notifications.map((item) => ({ ...item })),
      };
    },

    async markAsRead(id: string) {
      notifications = notifications.map((item) =>
        item.id === id ? { ...item, isRead: true } : item
      );
      return { ok: true, data: undefined };
    },

    async markAllAsRead() {
      notifications = notifications.map((item) =>
        item.isRead ? item : { ...item, isRead: true }
      );
      return { ok: true, data: undefined };
    },

    async getPreferences() {
      return {
        ok: true,
        data: { ...preferences },
      };
    },

    async updatePreferences(nextPrefs: NotificationPreferences) {
      const parsed = notificationPreferencesSchema.safeParse(nextPrefs);
      if (!parsed.success) {
        return {
          ok: false,
          error: 'Invalid notification preference payload.',
        };
      }
      preferences = { ...parsed.data };
      return {
        ok: true,
        data: { ...preferences },
      };
    },

    async clearReadNotifications() {
      notifications = notifications.filter((item) => !item.isRead);
      return { ok: true, data: undefined };
    },

    async clearAllNotifications() {
      notifications = [];
      return { ok: true, data: undefined };
    },

    async restoreSampleNotifications() {
      notifications = sortNewestFirst(createSampleNotifications());
      return {
        ok: true,
        data: notifications.map((item) => ({ ...item })),
      };
    },

    async resetPreferences() {
      preferences = { ...DEFAULT_NOTIFICATION_PREFERENCES };
      return {
        ok: true,
        data: { ...preferences },
      };
    },
  };
}

export const prototypeNotificationService: StudentNotificationService =
  createPrototypeNotificationService();

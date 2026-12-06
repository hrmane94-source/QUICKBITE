import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  notificationPreferencesSchema,
  notificationTypeSchema,
  studentNotificationSchema,
  type Database,
  type NotificationPreferences,
  type StudentNotification,
} from '@quickbite/shared';

import { supabase } from '@/lib/supabase';

export type NotificationServiceResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string };

export interface ListNotificationsOptions {
  readonly simulateError?: boolean;
}

export type NotificationRow = Database['public']['Tables']['notifications']['Row'];
export type NotificationPreferencesRow =
  Database['public']['Tables']['notification_preferences']['Row'];

export interface StudentNotificationService {
  listNotifications(
    userId: string,
    options?: ListNotificationsOptions
  ): Promise<NotificationServiceResult<readonly StudentNotification[]>>;
  markAsRead(id: string, userId: string): Promise<NotificationServiceResult<void>>;
  markAllAsRead(userId: string): Promise<NotificationServiceResult<void>>;
  clearAllRead(userId: string): Promise<NotificationServiceResult<void>>;
  clearAllNotifications(userId: string): Promise<NotificationServiceResult<void>>;
  getPreferences(
    userId: string
  ): Promise<NotificationServiceResult<NotificationPreferences>>;
  updatePreferences(
    userId: string,
    prefs: NotificationPreferences
  ): Promise<NotificationServiceResult<NotificationPreferences>>;
  resetPreferences(
    userId: string
  ): Promise<NotificationServiceResult<NotificationPreferences>>;
  restoreSampleNotifications?(
    userId?: string
  ): Promise<NotificationServiceResult<readonly StudentNotification[]>>;
}

const NOTIFICATION_SELECT_COLUMNS =
  'id, user_id, type, title, message, related_order_id, action_route, is_read, read_at, dedup_key, created_at';

const PREFERENCES_SELECT_COLUMNS =
  'user_id, order_placed, order_accepted, order_preparing, order_ready, order_completed, order_cancelled_or_rejected, general_announcements, promotional_offers, created_at, updated_at';

/**
 * Maps a Postgres `public.notifications` row into `@quickbite/shared` `StudentNotification`.
 */
export function mapNotificationRowToStudentNotification(
  row: Partial<NotificationRow> & Record<string, unknown>
): StudentNotification | null {
  if (typeof row.id !== 'string' || typeof row.title !== 'string' || typeof row.message !== 'string') {
    return null;
  }

  const parsedType = notificationTypeSchema.safeParse(row.type);
  const rawCreatedAt =
    typeof row.created_at === 'string' ? Date.parse(row.created_at) : Number.NaN;
  const createdAt = Number.isNaN(rawCreatedAt)
    ? new Date().toISOString()
    : new Date(rawCreatedAt).toISOString();

  const trimmedTitle = row.title.trim().slice(0, 120);
  const trimmedMessage = row.message.trim().slice(0, 400);
  if (!trimmedTitle || !trimmedMessage) {
    return null;
  }

  const relatedOrderId =
    typeof row.related_order_id === 'string' && row.related_order_id.trim().length > 0
      ? row.related_order_id.trim().slice(0, 80)
      : undefined;

  const actionRoute =
    typeof row.action_route === 'string' && row.action_route.trim().length > 0
      ? row.action_route.trim().slice(0, 160)
      : undefined;

  const candidate: StudentNotification = {
    id: row.id,
    title: trimmedTitle,
    message: trimmedMessage,
    type: parsedType.success ? parsedType.data : 'GENERAL',
    createdAt,
    isRead: Boolean(row.is_read),
    ...(relatedOrderId ? { relatedOrderId } : {}),
    ...(actionRoute ? { actionRoute } : {}),
    isSample: false,
  };

  const validated = studentNotificationSchema.safeParse(candidate);
  if (!validated.success) {
    return null;
  }

  return {
    ...validated.data,
    isSample: false,
  };
}

/**
 * Maps a Postgres `public.notification_preferences` row into `@quickbite/shared` `NotificationPreferences`.
 */
export function mapPreferencesRowToNotificationPreferences(
  row: Partial<NotificationPreferencesRow> | null
): NotificationPreferences {
  if (!row) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }

  const parsed = notificationPreferencesSchema.safeParse({
    orderPlaced: row.order_placed ?? DEFAULT_NOTIFICATION_PREFERENCES.orderPlaced,
    orderAccepted:
      row.order_accepted ?? DEFAULT_NOTIFICATION_PREFERENCES.orderAccepted,
    orderPreparing:
      row.order_preparing ?? DEFAULT_NOTIFICATION_PREFERENCES.orderPreparing,
    orderReady: row.order_ready ?? DEFAULT_NOTIFICATION_PREFERENCES.orderReady,
    orderCompleted:
      row.order_completed ?? DEFAULT_NOTIFICATION_PREFERENCES.orderCompleted,
    orderCancelledOrRejected:
      row.order_cancelled_or_rejected ??
      DEFAULT_NOTIFICATION_PREFERENCES.orderCancelledOrRejected,
    generalAnnouncements:
      row.general_announcements ??
      DEFAULT_NOTIFICATION_PREFERENCES.generalAnnouncements,
    promotionalOffers:
      row.promotional_offers ??
      DEFAULT_NOTIFICATION_PREFERENCES.promotionalOffers,
  });

  return parsed.success ? parsed.data : { ...DEFAULT_NOTIFICATION_PREFERENCES };
}

function getClientOrFailure():
  | { readonly ok: true; readonly client: NonNullable<typeof supabase> }
  | { readonly ok: false; readonly error: string } {
  if (!supabase) {
    return {
      ok: false,
      error:
        'Supabase client is not configured. Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
    };
  }
  return { ok: true, client: supabase };
}

/**
 * Persistent Supabase-backed notification & preference service.
 * Never returns fake sample alerts for signed-in users.
 */
export class SupabaseNotificationService implements StudentNotificationService {
  async listNotifications(
    userId: string,
    options?: ListNotificationsOptions
  ): Promise<NotificationServiceResult<readonly StudentNotification[]>> {
    if (!userId) {
      return {
        ok: false,
        error: 'Sign in required to load notifications.',
      };
    }

    if (__DEV__ && options?.simulateError) {
      return {
        ok: false,
        error: 'Simulated notification fetch failure (__DEV__).',
      };
    }

    const clientCheck = getClientOrFailure();
    if (!clientCheck.ok) {
      return clientCheck;
    }

    const { data, error } = await clientCheck.client
      .from('notifications')
      .select(NOTIFICATION_SELECT_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      return {
        ok: false,
        error: error.message || 'Unable to load notifications right now.',
      };
    }

    const mapped = (data ?? [])
      .map((row) => mapNotificationRowToStudentNotification(row))
      .filter((item): item is StudentNotification => item !== null);

    return { ok: true, data: mapped };
  }

  async markAsRead(
    id: string,
    userId: string
  ): Promise<NotificationServiceResult<void>> {
    if (!userId) {
      return { ok: false, error: 'Sign in required.' };
    }

    const clientCheck = getClientOrFailure();
    if (!clientCheck.ok) {
      return clientCheck;
    }

    const { error } = await clientCheck.client
      .from('notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      return {
        ok: false,
        error: error.message || 'Unable to mark notification as read.',
      };
    }

    return { ok: true, data: undefined };
  }

  async markAllAsRead(userId: string): Promise<NotificationServiceResult<void>> {
    if (!userId) {
      return { ok: false, error: 'Sign in required.' };
    }

    const clientCheck = getClientOrFailure();
    if (!clientCheck.ok) {
      return clientCheck;
    }

    const { error } = await clientCheck.client
      .from('notifications')
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) {
      return {
        ok: false,
        error: error.message || 'Unable to mark all notifications as read.',
      };
    }

    return { ok: true, data: undefined };
  }

  async clearAllRead(userId: string): Promise<NotificationServiceResult<void>> {
    if (!userId) {
      return { ok: false, error: 'Sign in required.' };
    }

    const clientCheck = getClientOrFailure();
    if (!clientCheck.ok) {
      return clientCheck;
    }

    const { error } = await clientCheck.client
      .from('notifications')
      .delete()
      .eq('user_id', userId)
      .eq('is_read', true);

    if (error) {
      return {
        ok: false,
        error: error.message || 'Unable to clear read notifications.',
      };
    }

    return { ok: true, data: undefined };
  }

  async clearAllNotifications(
    userId: string
  ): Promise<NotificationServiceResult<void>> {
    if (!userId) {
      return { ok: false, error: 'Sign in required.' };
    }

    const clientCheck = getClientOrFailure();
    if (!clientCheck.ok) {
      return clientCheck;
    }

    const { error } = await clientCheck.client
      .from('notifications')
      .delete()
      .eq('user_id', userId);

    if (error) {
      return {
        ok: false,
        error: error.message || 'Unable to clear notifications.',
      };
    }

    return { ok: true, data: undefined };
  }

  async getPreferences(
    userId: string
  ): Promise<NotificationServiceResult<NotificationPreferences>> {
    if (!userId) {
      return {
        ok: false,
        error: 'Sign in required to load notification preferences.',
      };
    }

    const clientCheck = getClientOrFailure();
    if (!clientCheck.ok) {
      return clientCheck;
    }

    const { data, error } = await clientCheck.client
      .from('notification_preferences')
      .select(PREFERENCES_SELECT_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error: error.message || 'Unable to load notification preferences.',
      };
    }

    return {
      ok: true,
      data: mapPreferencesRowToNotificationPreferences(data),
    };
  }

  async updatePreferences(
    userId: string,
    prefs: NotificationPreferences
  ): Promise<NotificationServiceResult<NotificationPreferences>> {
    if (!userId) {
      return {
        ok: false,
        error: 'Sign in required to save notification preferences.',
      };
    }

    const parsed = notificationPreferencesSchema.safeParse(prefs);
    if (!parsed.success) {
      return {
        ok: false,
        error: 'Invalid notification preference payload.',
      };
    }

    const clientCheck = getClientOrFailure();
    if (!clientCheck.ok) {
      return clientCheck;
    }

    const upsertRow: Database['public']['Tables']['notification_preferences']['Insert'] = {
      user_id: userId,
      order_placed: parsed.data.orderPlaced,
      order_accepted: parsed.data.orderAccepted,
      order_preparing: parsed.data.orderPreparing,
      order_ready: parsed.data.orderReady,
      order_completed: parsed.data.orderCompleted,
      order_cancelled_or_rejected: parsed.data.orderCancelledOrRejected,
      general_announcements: parsed.data.generalAnnouncements,
      promotional_offers: parsed.data.promotionalOffers,
    };

    const { data, error } = await clientCheck.client
      .from('notification_preferences')
      .upsert(upsertRow, { onConflict: 'user_id' })
      .select(PREFERENCES_SELECT_COLUMNS)
      .single();

    if (error) {
      return {
        ok: false,
        error: error.message || 'Unable to save notification preferences.',
      };
    }

    return {
      ok: true,
      data: mapPreferencesRowToNotificationPreferences(data),
    };
  }

  async resetPreferences(
    userId: string
  ): Promise<NotificationServiceResult<NotificationPreferences>> {
    return this.updatePreferences(userId, { ...DEFAULT_NOTIFICATION_PREFERENCES });
  }

  async restoreSampleNotifications(
    userId?: string
  ): Promise<NotificationServiceResult<readonly StudentNotification[]>> {
    if (userId || !__DEV__) {
      return {
        ok: false,
        error:
          'Sample alerts cannot be injected into signed-in student accounts.',
      };
    }

    return {
      ok: true,
      data: sortNewestFirst(createSampleNotifications()),
    };
  }
}

export const supabaseNotificationService = new SupabaseNotificationService();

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
 * Unauthenticated `__DEV__` offline preview helper ONLY.
 * Never invoked for signed-in student accounts.
 */
export function createSampleNotifications(
  referenceDate: Date = new Date()
): StudentNotification[] {
  if (!__DEV__) {
    return [];
  }

  const fixtures: StudentNotification[] = [
    {
      id: '11111111-1111-4111-8111-111111111001',
      title: '[Sample] Order ready for pickup',
      message:
        'Offline __DEV__ preview: Mock counter token ready at Main Campus Canteen.',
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
        'Offline __DEV__ preview: Kitchen status moved to Preparing.',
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
        'Offline __DEV__ preview: Evening snack counters remain open until 8:30 PM.',
      type: 'GENERAL',
      createdAt: buildPastDayIso(1, 16, 20, referenceDate),
      isRead: true,
      actionRoute: '/(tabs)',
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

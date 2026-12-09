import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferenceKey,
  type NotificationPreferences,
  type StudentNotification,
} from '@quickbite/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { supabase } from '@/lib/supabase';
import {
  createSampleNotifications,
  mapNotificationRowToStudentNotification,
  supabaseNotificationService,
  type StudentNotificationService,
} from '@/services/notification-service';
import {
  DEFAULT_PUSH_CAPABILITY_STATUS,
  unconfiguredPushAdapter,
  type PushCapabilityStatus,
} from '@/services/push-notification-prep';
import { useAuth } from '@/state/auth-context';

export type NotificationDateBucket = 'Today' | 'Yesterday' | 'Earlier';

export interface NotificationSection {
  readonly label: NotificationDateBucket;
  readonly items: readonly StudentNotification[];
}

export type NotificationSyncLabel =
  | 'Live Realtime'
  | 'Connecting...'
  | 'Sign in required';

export interface NotificationContextValue {
  readonly notifications: readonly StudentNotification[];
  readonly groupedNotifications: readonly NotificationSection[];
  readonly unreadCount: number;
  readonly preferences: NotificationPreferences;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly lastSyncLabel: string;
  readonly pushPrepStatus: PushCapabilityStatus;
  refreshNotifications: (options?: { simulateError?: boolean }) => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  clearAllRead: () => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  restoreSampleNotifications: () => Promise<void>;
  updatePreference: (key: NotificationPreferenceKey, value: boolean) => Promise<void>;
  resetPreferences: () => Promise<void>;
}

const BUCKET_ORDER: readonly NotificationDateBucket[] = [
  'Today',
  'Yesterday',
  'Earlier',
];

function sortNewestFirst(
  items: readonly StudentNotification[]
): StudentNotification[] {
  return [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

function upsertNotificationSorted(
  items: readonly StudentNotification[],
  incoming: StudentNotification
): StudentNotification[] {
  const withoutExisting = items.filter((item) => item.id !== incoming.id);
  return sortNewestFirst([incoming, ...withoutExisting]);
}

/**
 * Buckets notifications into Today, Yesterday, and Earlier based on local
 * calendar day boundaries, sorted newest-first within each bucket.
 */
export function groupNotificationsByDate(
  items: readonly StudentNotification[],
  referenceDate: Date = new Date()
): readonly NotificationSection[] {
  const startOfTodayMs = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  ).getTime();

  const startOfYesterdayMs = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - 1
  ).getTime();

  const buckets: Record<NotificationDateBucket, StudentNotification[]> = {
    Today: [],
    Yesterday: [],
    Earlier: [],
  };

  const sorted = sortNewestFirst(items);

  for (const item of sorted) {
    const timestampMs = new Date(item.createdAt).getTime();
    if (Number.isNaN(timestampMs)) {
      buckets.Earlier.push(item);
      continue;
    }

    if (timestampMs >= startOfTodayMs) {
      buckets.Today.push(item);
    } else if (timestampMs >= startOfYesterdayMs) {
      buckets.Yesterday.push(item);
    } else {
      buckets.Earlier.push(item);
    }
  }

  return BUCKET_ORDER.filter((label) => buckets[label].length > 0).map(
    (label) => ({
      label,
      items: buckets[label],
    })
  );
}

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined
);

interface NotificationProviderProps {
  readonly children: ReactNode;
  readonly service?: StudentNotificationService;
}

export function NotificationProvider({
  children,
  service = supabaseNotificationService,
}: NotificationProviderProps) {
  const { user, isAuthenticated, status } = useAuth();
  const activeUserId = isAuthenticated && user ? user.id : null;

  const [notifications, setNotifications] = useState<readonly StudentNotification[]>([]);
  const [devPreviewNotifications, setDevPreviewNotifications] = useState<
    readonly StudentNotification[]
  >([]);
  const [preferences, setPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncLabel, setLastSyncLabel] =
    useState<NotificationSyncLabel>('Connecting...');
  const [pushPrepStatus] = useState<PushCapabilityStatus>(() =>
    unconfiguredPushAdapter.getCapabilityStatus() ?? DEFAULT_PUSH_CAPABILITY_STATUS
  );

  const isMountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const preferencesRef = useRef<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    preferencesRef.current = activeUserId
      ? preferences
      : DEFAULT_NOTIFICATION_PREFERENCES;
  }, [activeUserId, preferences]);

  useEffect(() => {
    if (status === 'restoring' || !activeUserId) {
      requestSeqRef.current += 1;
      return;
    }

    const requestId = ++requestSeqRef.current;
    let isActiveEffect = true;

    const loadInitialForUser = async () => {
      setIsLoading(true);
      setError(null);
      setLastSyncLabel('Connecting...');

      const [notificationsRes, preferencesRes] = await Promise.all([
        service.listNotifications(activeUserId),
        service.getPreferences(activeUserId),
      ]);

      if (
        !isMountedRef.current ||
        !isActiveEffect ||
        requestSeqRef.current !== requestId
      ) {
        return;
      }

      if (notificationsRes.ok) {
        setNotifications(sortNewestFirst(notificationsRes.data));
      } else {
        setError(notificationsRes.error);
      }

      if (preferencesRes.ok) {
        preferencesRef.current = preferencesRes.data;
        setPreferences(preferencesRes.data);
      } else if (notificationsRes.ok) {
        setError(preferencesRes.error);
      }

      setIsLoading(false);
    };

    void loadInitialForUser();

    if (!supabase) {
      return () => {
        isActiveEffect = false;
      };
    }

    const client = supabase;
    const notifChannelName = `student-notifications:${activeUserId}:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const channel = client
      .channel(notifChannelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${activeUserId}`,
        },
        (payload) => {
          if (!isMountedRef.current || !isActiveEffect) return;

          if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: unknown } | null)?.id;
            if (typeof deletedId === 'string') {
              setNotifications((prev) =>
                prev.filter((item) => item.id !== deletedId)
              );
            }
            return;
          }

          if (
            payload.eventType === 'INSERT' ||
            payload.eventType === 'UPDATE'
          ) {
            const row = payload.new as Record<string, unknown> | null;
            if (!row) return;
            const mapped = mapNotificationRowToStudentNotification(row);
            if (!mapped) return;

            setNotifications((prev) => upsertNotificationSorted(prev, mapped));
          }
        }
      )
      .subscribe((subscriptionStatus) => {
        if (!isMountedRef.current || !isActiveEffect) return;

        if (subscriptionStatus === 'SUBSCRIBED') {
          setLastSyncLabel('Live Realtime');
        } else if (
          subscriptionStatus === 'CHANNEL_ERROR' ||
          subscriptionStatus === 'TIMED_OUT' ||
          subscriptionStatus === 'CLOSED'
        ) {
          setLastSyncLabel('Connecting...');
        }
      });

    return () => {
      isActiveEffect = false;
      void client.removeChannel(channel);
    };
  }, [activeUserId, service, status]);

  const refreshNotifications = useCallback(
    async (options?: { simulateError?: boolean }) => {
      if (!activeUserId) {
        setNotifications([]);
        setError(null);
        setIsLoading(false);
        setLastSyncLabel('Sign in required');
        return;
      }

      const requestId = ++requestSeqRef.current;
      setIsLoading(true);
      setError(null);

      const [notificationsRes, preferencesRes] = await Promise.all([
        service.listNotifications(activeUserId, options),
        service.getPreferences(activeUserId),
      ]);

      if (!isMountedRef.current || requestSeqRef.current !== requestId) return;

      if (notificationsRes.ok) {
        setNotifications(sortNewestFirst(notificationsRes.data));
      } else {
        setError(notificationsRes.error);
      }

      if (preferencesRes.ok) {
        preferencesRef.current = preferencesRes.data;
        setPreferences(preferencesRes.data);
      } else if (notificationsRes.ok) {
        setError(preferencesRes.error);
      }

      setIsLoading(false);
    },
    [activeUserId, service]
  );

  const markAsRead = useCallback(
    async (notificationId: string) => {
      if (!activeUserId) {
        setError('Sign in required to update notifications.');
        return;
      }

      const res = await service.markAsRead(notificationId, activeUserId);
      if (!isMountedRef.current) return;

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setError(null);
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notificationId ? { ...item, isRead: true } : item
        )
      );
    },
    [activeUserId, service]
  );

  const markAllAsRead = useCallback(async () => {
    if (!activeUserId) {
      setError('Sign in required to update notifications.');
      return;
    }

    const res = await service.markAllAsRead(activeUserId);
    if (!isMountedRef.current) return;

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setError(null);
    setNotifications((prev) =>
      prev.map((item) => (item.isRead ? item : { ...item, isRead: true }))
    );
  }, [activeUserId, service]);

  const clearAllRead = useCallback(async () => {
    if (!activeUserId) {
      setError('Sign in required to clear notifications.');
      return;
    }

    const res = await service.clearAllRead(activeUserId);
    if (!isMountedRef.current) return;

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setError(null);
    setNotifications((prev) => prev.filter((item) => !item.isRead));
  }, [activeUserId, service]);

  const clearAllNotifications = useCallback(async () => {
    if (!activeUserId) {
      setError('Sign in required to clear notifications.');
      return;
    }

    const res = await service.clearAllNotifications(activeUserId);
    if (!isMountedRef.current) return;

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setError(null);
    setNotifications([]);
  }, [activeUserId, service]);

  const restoreSampleNotifications = useCallback(async () => {
    if (activeUserId || !__DEV__) {
      return;
    }

    const sampleItems = sortNewestFirst(createSampleNotifications());
    if (!isMountedRef.current) return;

    setDevPreviewNotifications(sampleItems);
  }, [activeUserId]);

  const updatePreference = useCallback(
    async (key: NotificationPreferenceKey, value: boolean) => {
      if (!activeUserId) {
        setError('Sign in required to update notification preferences.');
        return;
      }

      const previousValue = preferencesRef.current[key];
      const nextPreferences: NotificationPreferences = {
        ...preferencesRef.current,
        [key]: value,
      };
      preferencesRef.current = nextPreferences;
      setPreferences(nextPreferences);

      const res = await service.updatePreferences(activeUserId, nextPreferences);
      if (!isMountedRef.current) return;

      if (res.ok) {
        preferencesRef.current = res.data;
        setPreferences(res.data);
        setError(null);
      } else {
        const rolledBack: NotificationPreferences = {
          ...preferencesRef.current,
          [key]: previousValue,
        };
        preferencesRef.current = rolledBack;
        setPreferences(rolledBack);
        setError(res.error);
      }
    },
    [activeUserId, service]
  );

  const resetPreferences = useCallback(async () => {
    if (!activeUserId) {
      setError('Sign in required to reset notification preferences.');
      return;
    }

    const previousPreferences = preferencesRef.current;
    preferencesRef.current = { ...DEFAULT_NOTIFICATION_PREFERENCES };
    setPreferences({ ...DEFAULT_NOTIFICATION_PREFERENCES });

    const res = await service.resetPreferences(activeUserId);
    if (!isMountedRef.current) return;

    if (res.ok) {
      preferencesRef.current = res.data;
      setPreferences(res.data);
      setError(null);
    } else {
      preferencesRef.current = previousPreferences;
      setPreferences(previousPreferences);
      setError(res.error);
    }
  }, [activeUserId, service]);

  const effectiveNotifications = useMemo(() => {
    if (status === 'restoring') return [];
    if (activeUserId) return notifications;
    return __DEV__ ? devPreviewNotifications : [];
  }, [activeUserId, devPreviewNotifications, notifications, status]);

  const effectivePreferences = useMemo(
    () => (activeUserId ? preferences : DEFAULT_NOTIFICATION_PREFERENCES),
    [activeUserId, preferences]
  );

  const effectiveIsLoading = status === 'restoring' || (Boolean(activeUserId) && isLoading);
  const effectiveError = activeUserId ? error : null;
  const effectiveLastSyncLabel: NotificationSyncLabel =
    status === 'restoring'
      ? 'Connecting...'
      : activeUserId
        ? lastSyncLabel
        : 'Sign in required';

  const groupedNotifications = useMemo(
    () => groupNotificationsByDate(effectiveNotifications),
    [effectiveNotifications]
  );

  const unreadCount = useMemo(
    () => effectiveNotifications.filter((item) => !item.isRead).length,
    [effectiveNotifications]
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications: effectiveNotifications,
      groupedNotifications,
      unreadCount,
      preferences: effectivePreferences,
      isLoading: effectiveIsLoading,
      error: effectiveError,
      lastSyncLabel: effectiveLastSyncLabel,
      pushPrepStatus,
      refreshNotifications,
      markAsRead,
      markAllAsRead,
      clearAllRead,
      clearAllNotifications,
      restoreSampleNotifications,
      updatePreference,
      resetPreferences,
    }),
    [
      effectiveNotifications,
      groupedNotifications,
      unreadCount,
      effectivePreferences,
      effectiveIsLoading,
      effectiveError,
      effectiveLastSyncLabel,
      pushPrepStatus,
      refreshNotifications,
      markAsRead,
      markAllAsRead,
      clearAllRead,
      clearAllNotifications,
      restoreSampleNotifications,
      updatePreference,
      resetPreferences,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error(
      'useNotifications must be used within a NotificationProvider'
    );
  }
  return ctx;
}

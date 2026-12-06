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

import {
  prototypeNotificationService,
  type StudentNotificationService,
} from '@/services/notification-service';
import {
  DEFAULT_PUSH_CAPABILITY_STATUS,
  unconfiguredPushAdapter,
  type PushCapabilityStatus,
} from '@/services/push-notification-prep';

export type NotificationDateBucket = 'Today' | 'Yesterday' | 'Earlier';

export interface NotificationSection {
  readonly label: NotificationDateBucket;
  readonly items: readonly StudentNotification[];
}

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

const LOCAL_SYNC_LABEL = 'Local sample session';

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

  const sorted = [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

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
  service = prototypeNotificationService,
}: NotificationProviderProps) {
  const [notifications, setNotifications] = useState<readonly StudentNotification[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [pushPrepStatus] = useState<PushCapabilityStatus>(() =>
    unconfiguredPushAdapter.getCapabilityStatus() ?? DEFAULT_PUSH_CAPABILITY_STATUS
  );

  const isMountedRef = useRef(true);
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
    preferencesRef.current = preferences;
  }, [preferences]);

  const loadInitialState = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const [notificationsRes, preferencesRes] = await Promise.all([
      service.listNotifications(),
      service.getPreferences(),
    ]);

    if (!isMountedRef.current) return;

    if (notificationsRes.ok) {
      setNotifications(notificationsRes.data);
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
  }, [service]);

  useEffect(() => {
    void loadInitialState();
  }, [loadInitialState]);

  const refreshNotifications = useCallback(
    async (options?: { simulateError?: boolean }) => {
      setIsLoading(true);
      setError(null);
      const res = await service.listNotifications(options);
      if (!isMountedRef.current) return;

      if (res.ok) {
        setNotifications(res.data);
      } else {
        setError(res.error);
      }
      setIsLoading(false);
    },
    [service]
  );

  const markAsRead = useCallback(
    async (notificationId: string) => {
      const res = await service.markAsRead(notificationId);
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
    [service]
  );

  const markAllAsRead = useCallback(async () => {
    const res = await service.markAllAsRead();
    if (!isMountedRef.current) return;

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setError(null);
    setNotifications((prev) =>
      prev.map((item) => (item.isRead ? item : { ...item, isRead: true }))
    );
  }, [service]);

  const clearAllRead = useCallback(async () => {
    const res = await service.clearReadNotifications();
    if (!isMountedRef.current) return;

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setError(null);
    setNotifications((prev) => prev.filter((item) => !item.isRead));
  }, [service]);

  const clearAllNotifications = useCallback(async () => {
    const res = await service.clearAllNotifications();
    if (!isMountedRef.current) return;

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setError(null);
    setNotifications([]);
  }, [service]);

  const restoreSampleNotifications = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const res = await service.restoreSampleNotifications();
    if (!isMountedRef.current) return;

    if (res.ok) {
      setNotifications(res.data);
    } else {
      setError(res.error);
    }
    setIsLoading(false);
  }, [service]);

  const updatePreference = useCallback(
    async (key: NotificationPreferenceKey, value: boolean) => {
      const nextPreferences: NotificationPreferences = {
        ...preferencesRef.current,
        [key]: value,
      };
      preferencesRef.current = nextPreferences;
      setPreferences(nextPreferences);

      const res = await service.updatePreferences(nextPreferences);
      if (!isMountedRef.current) return;

      if (res.ok) {
        preferencesRef.current = res.data;
        setPreferences(res.data);
        setError(null);
      } else {
        setError(res.error);
      }
    },
    [service]
  );

  const resetPreferences = useCallback(async () => {
    const res = await service.resetPreferences();
    if (!isMountedRef.current) return;

    if (res.ok) {
      preferencesRef.current = res.data;
      setPreferences(res.data);
      setError(null);
    } else {
      setError(res.error);
    }
  }, [service]);

  const groupedNotifications = useMemo(
    () => groupNotificationsByDate(notifications),
    [notifications]
  );

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications]
  );

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications,
      groupedNotifications,
      unreadCount,
      preferences,
      isLoading,
      error,
      lastSyncLabel: LOCAL_SYNC_LABEL,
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
      notifications,
      groupedNotifications,
      unreadCount,
      preferences,
      isLoading,
      error,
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

import {
  isOrderNotificationType,
  type NotificationType,
  type StudentNotification,
} from '@quickbite/shared';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import { useAuth } from '@/state/auth-context';
import {
  type NotificationSection,
  useNotifications,
} from '@/state/notification-context';

interface NotificationVisualMeta {
  readonly icon: AppIconName;
  readonly iconColor: string;
  readonly circleBg: string;
  readonly circleBorder: string;
  readonly typeLabel: string;
}

const NOTIFICATION_VISUALS: Record<NotificationType, NotificationVisualMeta> = {
  ORDER_READY: {
    icon: 'checkCircle',
    iconColor: ColorTokens.brand.primary,
    circleBg: ColorTokens.brand.accent,
    circleBorder: '#8BE2AE',
    typeLabel: 'Ready for Pickup',
  },
  ORDER_PREPARING: {
    icon: 'clock',
    iconColor: ColorTokens.brand.primary,
    circleBg: '#E6F0EF',
    circleBorder: '#B9D6D3',
    typeLabel: 'Preparing',
  },
  ORDER_ACCEPTED: {
    icon: 'receipt',
    iconColor: '#075985',
    circleBg: '#E0F2FE',
    circleBorder: '#BAE6FD',
    typeLabel: 'Accepted',
  },
  ORDER_PLACED: {
    icon: 'bag',
    iconColor: ColorTokens.brand.primary,
    circleBg: ColorTokens.brand.accentSoft,
    circleBorder: ColorTokens.brand.accent,
    typeLabel: 'Order Placed',
  },
  ORDER_COMPLETED: {
    icon: 'verifiedUser',
    iconColor: '#065F46',
    circleBg: '#D1FAE5',
    circleBorder: '#A7F3D0',
    typeLabel: 'Completed',
  },
  ORDER_CANCELLED: {
    icon: 'error',
    iconColor: ColorTokens.brand.highlightDeep,
    circleBg: '#FEE2E2',
    circleBorder: '#FECACA',
    typeLabel: 'Cancelled',
  },
  ORDER_REJECTED: {
    icon: 'error',
    iconColor: ColorTokens.brand.highlightDeep,
    circleBg: '#FEE2E2',
    circleBorder: '#FECACA',
    typeLabel: 'Rejected',
  },
  GENERAL: {
    icon: 'campaign',
    iconColor: ColorTokens.brand.primary,
    circleBg: ColorTokens.surface.cardElevated,
    circleBorder: ColorTokens.surface.divider,
    typeLabel: 'Campus Update',
  },
  PROMOTIONAL: {
    icon: 'tag',
    iconColor: '#9A3412',
    circleBg: '#FFEDD5',
    circleBorder: '#FED7AA',
    typeLabel: 'Offer',
  },
};

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const KNOWN_SAFE_ROUTES: Record<string, Href> = {
  '/(tabs)': '/(tabs)' as Href,
  '/(tabs)/index': '/(tabs)' as Href,
  '/(tabs)/orders': '/(tabs)/orders' as Href,
  '/(tabs)/profile': '/(tabs)/profile' as Href,
  '/help': '/help' as Href,
  '/notification-preferences': '/notification-preferences' as Href,
  '/cart': '/cart' as Href,
  '/checkout': '/checkout' as Href,
  '/order-tracking': '/order-tracking' as Href,
  '/legal/terms': '/legal/terms' as Href,
  '/legal/privacy': '/legal/privacy' as Href,
};

const SAFE_CANTEEN_ROUTE_PATTERN = /^\/canteen\/[a-zA-Z0-9-]+$/;
const SAFE_ORDER_TRACKING_ROUTE_PATTERN =
  /^\/order-tracking\?orderId=[a-zA-Z0-9-]+$/;

/**
 * Resolves an optional notification actionRoute against known Student App routes
 * so malformed or placeholder routes never trigger an unhandled navigation error.
 */
function resolveSafeAppRoute(route?: string): Href | null {
  if (!route) return null;
  const trimmed = route.trim();
  if (!trimmed) return null;
  if (trimmed in KNOWN_SAFE_ROUTES) {
    return KNOWN_SAFE_ROUTES[trimmed];
  }
  if (
    SAFE_CANTEEN_ROUTE_PATTERN.test(trimmed) ||
    SAFE_ORDER_TRACKING_ROUTE_PATTERN.test(trimmed)
  ) {
    return trimmed as Href;
  }
  return null;
}

/**
 * Formats an ISO timestamp into a deterministic date + time label across iOS, Android, and Web.
 */
function formatNotificationTimestamp(isoTimestamp: string): string {
  const parsedMs = Date.parse(isoTimestamp);
  if (Number.isNaN(parsedMs)) {
    return 'Recent';
  }

  const date = new Date(parsedMs);
  const now = new Date();

  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfTarget = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86_400_000);

  let dateLabel: string;
  if (dayDiff === 0) {
    dateLabel = 'Today';
  } else if (dayDiff === 1) {
    dateLabel = 'Yesterday';
  } else {
    dateLabel = `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
  }

  const hours24 = date.getHours();
  const meridiem = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${dateLabel} · ${hours12}:${minutes} ${meridiem}`;
}

interface NotificationCardProps {
  item: StudentNotification;
  onPressCard: (item: StudentNotification) => void;
  onPressMarkRead: (id: string) => void;
}

function NotificationCard({
  item,
  onPressCard,
  onPressMarkRead,
}: NotificationCardProps) {
  const visual = NOTIFICATION_VISUALS[item.type];
  const isUnread = !item.isRead;
  const isOrder = isOrderNotificationType(item.type);
  const formattedTime = formatNotificationTimestamp(item.createdAt);
  const showSampleTag = item.isSample !== false;

  return (
    <Pressable
      onPress={() => onPressCard(item)}
      style={({ pressed }) => [
        styles.card,
        isUnread ? styles.cardUnread : styles.cardRead,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${isUnread ? 'Unread ' : ''}${visual.typeLabel} notification: ${item.title}. ${item.message}`}>
      <View style={styles.cardTopRow}>
        <View
          style={[
            styles.iconCircle,
            {
              backgroundColor: visual.circleBg,
              borderColor: visual.circleBorder,
            },
          ]}>
          <AppIcon name={visual.icon} size={20} color={visual.iconColor} />
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardMetaTop}>
            <View style={styles.metaPillsRow}>
              <Text style={styles.typeLabel}>{visual.typeLabel}</Text>
              {showSampleTag && (
                <View style={styles.sampleTag}>
                  <Text style={styles.sampleTagText}>Sample</Text>
                </View>
              )}
            </View>

            {isUnread ? (
              <View style={styles.unreadIndicatorWrap}>
                <View style={styles.unreadDot} />
                <Text style={styles.unreadPillText}>New</Text>
              </View>
            ) : (
              <View style={styles.readPill}>
                <Text style={styles.readPillText}>Read</Text>
              </View>
            )}
          </View>

          <Text
            style={[
              styles.cardTitle,
              isUnread ? styles.cardTitleUnread : styles.cardTitleRead,
            ]}
            numberOfLines={2}>
            {item.title}
          </Text>

          <Text style={styles.cardMessage}>{item.message}</Text>

          <View style={styles.cardFooterRow}>
            <Text style={styles.timestampText}>{formattedTime}</Text>

            <View style={styles.cardActionsRight}>
              {isUnread && (
                <Pressable
                  onPress={(event) => {
                    event.stopPropagation?.();
                    onPressMarkRead(item.id);
                  }}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.markSingleBtn,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Mark "${item.title}" as read`}>
                  <AppIcon
                    name="doneAll"
                    size={13}
                    color={ColorTokens.brand.primary}
                  />
                  <Text style={styles.markSingleBtnText}>Mark as read</Text>
                </Pressable>
              )}

              {isOrder && (
                <View style={styles.trackHint}>
                  <Text style={styles.trackHintText}>Track order</Text>
                  <AppIcon
                    name="chevronRight"
                    size={14}
                    color={ColorTokens.brand.primary}
                  />
                </View>
              )}
            </View>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated, status } = useAuth();
  const {
    notifications,
    groupedNotifications,
    unreadCount,
    isLoading,
    error,
    lastSyncLabel,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    clearAllRead,
    clearAllNotifications,
    restoreSampleNotifications,
  } = useNotifications();

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = (message: string) => {
    setFeedbackMessage(message);
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackMessage(null);
      feedbackTimerRef.current = null;
    }, 2600);
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as Href);
    }
  };

  const handleOpenPreferences = () => {
    router.push('/notification-preferences' as Href);
  };

  const handleCardPress = (item: StudentNotification) => {
    const wasUnread = !item.isRead;
    if (wasUnread && isAuthenticated) {
      void markAsRead(item.id);
    }

    if (isOrderNotificationType(item.type)) {
      const trimmedOrderId = item.relatedOrderId?.trim();
      if (trimmedOrderId) {
        router.push({
          pathname: '/order-tracking',
          params: { orderId: trimmedOrderId },
        });
        return;
      }

      if (
        item.actionRoute === '/(tabs)/orders' ||
        item.actionRoute === '/order-tracking'
      ) {
        router.push(item.actionRoute as Href);
        return;
      }

      router.push('/(tabs)/orders' as Href);
      return;
    }

    const safeRoute = resolveSafeAppRoute(item.actionRoute);
    if (safeRoute) {
      router.push(safeRoute);
      return;
    }

    if (wasUnread && isAuthenticated) {
      showFeedback('Marked as read');
    }
  };

  const handleMarkSingleRead = async (id: string) => {
    await markAsRead(id);
    showFeedback('Marked as read');
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    await markAllAsRead();
    showFeedback('All notifications marked as read');
  };

  const handleClearRead = async () => {
    if (notifications.length <= unreadCount) return;
    await clearAllRead();
    showFeedback('Cleared read notifications');
  };

  const handleClearAll = async () => {
    if (notifications.length === 0) return;
    await clearAllNotifications();
    showFeedback('Cleared all notifications');
  };

  const handleRestoreSamples = async () => {
    if (isAuthenticated || !__DEV__) return;
    await restoreSampleNotifications();
    showFeedback('Offline __DEV__ sample alerts loaded');
  };

  const showSignInRequired =
    status !== 'restoring' && !isAuthenticated && notifications.length === 0;
  const readCount = Math.max(0, notifications.length - unreadCount);
  const nonEmptySections: readonly NotificationSection[] =
    groupedNotifications.filter((section) => section.items.length > 0);
  const showInitialLoading =
    (status === 'restoring' || isLoading) && notifications.length === 0;
  const showFullErrorState =
    !showSignInRequired && Boolean(error) && notifications.length === 0;
  const showEmptyState =
    !showSignInRequired && !showInitialLoading && !error && notifications.length === 0;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Curved Deep Teal Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <View style={styles.decorCircle} pointerEvents="none" />

        <View style={styles.headerTopRow}>
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <AppIcon name="back" size={20} color={ColorTokens.text.inverse} />
          </Pressable>

          <View style={styles.headerRightControls}>
            <View
              style={[
                styles.unreadCountBadge,
                unreadCount === 0 && styles.unreadCountBadgeCaughtUp,
              ]}>
              <Text
                style={[
                  styles.unreadCountText,
                  unreadCount === 0 && styles.unreadCountTextCaughtUp,
                ]}>
                {showSignInRequired
                  ? 'Sign in required'
                  : unreadCount > 0
                    ? `${unreadCount} unread`
                    : 'All caught up'}
              </Text>
            </View>

            <Pressable
              onPress={handleOpenPreferences}
              style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Notification preferences">
              <AppIcon name="sliders" size={19} color={ColorTokens.text.inverse} />
            </Pressable>
          </View>
        </View>

        <Text style={styles.headerTitle}>Notifications</Text>
        <Text style={styles.headerSubtitle}>{lastSyncLabel}</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading && notifications.length > 0}
            onRefresh={() => void refreshNotifications()}
            tintColor={ColorTokens.brand.primary}
            colors={[ColorTokens.brand.primary]}
          />
        }>
        <View style={styles.container}>
          {/* Honest Realtime Sync Disclosure Strip */}
          <View style={styles.prototypeStrip}>
            <View style={styles.prototypeIconWrap}>
              <AppIcon
                name="campaign"
                size={15}
                color={ColorTokens.brand.primary}
              />
            </View>
            <Text style={styles.prototypeStripText}>
              {isAuthenticated
                ? 'Live in-app notifications synced via Supabase Realtime. Push delivery awaits FCM/APNs credentials.'
                : 'Sign in to receive live in-app notifications synced via Supabase Realtime.'}
            </Text>
          </View>

          {/* Action Bar */}
          {!showSignInRequired && (
            <View style={styles.actionBar}>
              <Pressable
                onPress={() => void handleMarkAllRead()}
                disabled={!isAuthenticated || unreadCount === 0 || isLoading}
                style={({ pressed }) => [
                  styles.actionPill,
                  (!isAuthenticated || unreadCount === 0 || isLoading) &&
                    styles.actionPillDisabled,
                  pressed &&
                    isAuthenticated &&
                    unreadCount > 0 &&
                    !isLoading &&
                    styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Mark all as read"
                accessibilityState={{
                  disabled: !isAuthenticated || unreadCount === 0 || isLoading,
                }}>
                <AppIcon
                  name="doneAll"
                  size={15}
                  color={
                    !isAuthenticated || unreadCount === 0 || isLoading
                      ? ColorTokens.text.muted
                      : ColorTokens.brand.primary
                  }
                />
                <Text
                  style={[
                    styles.actionPillText,
                    (!isAuthenticated || unreadCount === 0 || isLoading) &&
                      styles.actionPillTextDisabled,
                  ]}>
                  Mark all as read
                </Text>
              </Pressable>

              {isAuthenticated && readCount > 0 && (
                <Pressable
                  onPress={() => void handleClearRead()}
                  disabled={isLoading}
                  style={({ pressed }) => [
                    styles.actionPill,
                    isLoading && styles.actionPillDisabled,
                    pressed && !isLoading && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Clear read notifications">
                  <AppIcon
                    name="trash"
                    size={14}
                    color={ColorTokens.text.secondary}
                  />
                  <Text style={styles.actionPillSecondaryText}>Clear read</Text>
                </Pressable>
              )}

              {isAuthenticated && notifications.length > 0 && (
                <Pressable
                  onPress={() => void handleClearAll()}
                  disabled={isLoading}
                  style={({ pressed }) => [
                    styles.actionPill,
                    isLoading && styles.actionPillDisabled,
                    pressed && !isLoading && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Clear all notifications">
                  <AppIcon
                    name="close"
                    size={14}
                    color={ColorTokens.brand.highlightDeep}
                  />
                  <Text style={styles.actionPillDangerText}>Clear all</Text>
                </Pressable>
              )}

              <Pressable
                onPress={handleOpenPreferences}
                style={({ pressed }) => [
                  styles.actionPill,
                  styles.preferencesPill,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Preferences">
                <AppIcon
                  name="sliders"
                  size={14}
                  color={ColorTokens.brand.primary}
                />
                <Text style={styles.actionPillText}>Preferences</Text>
              </Pressable>
            </View>
          )}

          {/* Subtle Feedback Toast Banner */}
          {!error && feedbackMessage && (
            <View style={styles.feedbackBanner} accessibilityLiveRegion="polite">
              <AppIcon
                name="checkCircle"
                size={16}
                color={ColorTokens.brand.primary}
              />
              <Text style={styles.feedbackBannerText}>{feedbackMessage}</Text>
            </View>
          )}

          {/* Inline Error Banner when notifications already exist */}
          {error && notifications.length > 0 && (
            <View style={styles.inlineErrorCard}>
              <View style={styles.inlineErrorTextRow}>
                <AppIcon
                  name="error"
                  size={18}
                  color={ColorTokens.brand.highlightDeep}
                />
                <Text style={styles.inlineErrorText}>{error}</Text>
              </View>
              <Pressable
                onPress={() => {
                  setFeedbackMessage(null);
                  void refreshNotifications();
                }}
                style={({ pressed }) => [styles.retrySmallBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Retry loading notifications">
                <Text style={styles.retrySmallBtnText}>Retry</Text>
              </Pressable>
            </View>
          )}

          {/* Sign-In Required State */}
          {showSignInRequired && (
            <View style={styles.stateCard}>
              <View style={styles.emptyIconCircle}>
                <AppIcon
                  name="shield"
                  size={28}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <Text style={styles.stateTitle}>Sign in to view notifications</Text>
              <Text style={styles.stateSub}>
                Live order status alerts and campus canteen announcements are synced to your student account.
              </Text>

              <View style={styles.emptyActionsWrap}>
                <Pressable
                  onPress={() => router.push('/(auth)/login' as Href)}
                  style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Sign In">
                  <Text style={styles.primaryBtnText}>Sign In</Text>
                </Pressable>

                <Pressable
                  onPress={handleOpenPreferences}
                  style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Notification Settings">
                  <AppIcon
                    name="sliders"
                    size={15}
                    color={ColorTokens.brand.primary}
                  />
                  <Text style={styles.secondaryBtnText}>Notification Settings</Text>
                </Pressable>

                {__DEV__ && (
                  <Pressable
                    onPress={() => void handleRestoreSamples()}
                    style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Preview Offline Samples">
                    <AppIcon
                      name="refresh"
                      size={15}
                      color={ColorTokens.brand.primary}
                    />
                    <Text style={styles.secondaryBtnText}>
                      Preview Offline Samples (__DEV__)
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {/* Loading State */}
          {showInitialLoading && (
            <View style={styles.stateCard}>
              <ActivityIndicator
                size="large"
                color={ColorTokens.brand.primary}
              />
              <Text style={styles.stateTitle}>Loading notifications...</Text>
              <Text style={styles.stateSub}>
                Syncing your live campus alert feed
              </Text>
              <View style={styles.skeletonList}>
                <View style={styles.skeletonCard} />
                <View style={styles.skeletonCard} />
              </View>
            </View>
          )}

          {/* Error State (no cached items) */}
          {showFullErrorState && (
            <View style={styles.stateCard}>
              <View style={styles.errorIconCircle}>
                <AppIcon
                  name="error"
                  size={28}
                  color={ColorTokens.brand.highlightDeep}
                />
              </View>
              <Text style={styles.stateTitle}>Unable to load notifications</Text>
              <Text style={styles.stateSub}>{error}</Text>
              <Pressable
                onPress={() => {
                  setFeedbackMessage(null);
                  void refreshNotifications();
                }}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Retry">
                <AppIcon
                  name="refresh"
                  size={16}
                  color={ColorTokens.text.inverse}
                />
                <Text style={styles.primaryBtnText}>Retry</Text>
              </Pressable>
            </View>
          )}

          {/* Empty State */}
          {showEmptyState && (
            <View style={styles.stateCard}>
              <View style={styles.emptyIconCircle}>
                <AppIcon
                  name="notificationsOff"
                  size={30}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <Text style={styles.stateTitle}>No notifications yet</Text>
              <Text style={styles.stateSub}>
                Order status updates and campus canteen announcements will appear here automatically.
              </Text>

              <View style={styles.emptyActionsWrap}>
                <Pressable
                  onPress={() => void refreshNotifications()}
                  style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Refresh Notifications">
                  <AppIcon
                    name="refresh"
                    size={16}
                    color={ColorTokens.text.inverse}
                  />
                  <Text style={styles.primaryBtnText}>Refresh</Text>
                </Pressable>

                <Pressable
                  onPress={handleOpenPreferences}
                  style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Notification Settings">
                  <AppIcon
                    name="sliders"
                    size={15}
                    color={ColorTokens.brand.primary}
                  />
                  <Text style={styles.secondaryBtnText}>Notification Settings</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Grouped Notifications List (Today / Yesterday / Earlier) */}
          {!showSignInRequired &&
            !showInitialLoading &&
            !showFullErrorState &&
            nonEmptySections.map((section) => (
              <View key={section.label} style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>{section.label}</Text>
                  <View style={styles.sectionCountPill}>
                    <Text style={styles.sectionCountText}>
                      {section.items.length}
                    </Text>
                  </View>
                </View>

                <View style={styles.sectionCards}>
                  {section.items.map((item) => (
                    <NotificationCard
                      key={item.id}
                      item={item}
                      onPressCard={handleCardPress}
                      onPressMarkRead={(id) => void handleMarkSingleRead(id)}
                    />
                  ))}
                </View>
              </View>
            ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
  },
  header: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: Radii.xl,
    borderBottomRightRadius: Radii.xl,
    overflow: 'hidden',
    position: 'relative',
  },
  decorCircle: {
    position: 'absolute',
    right: -36,
    top: -24,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(185, 245, 208, 0.08)',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  unreadCountBadge: {
    backgroundColor: ColorTokens.brand.accent,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  unreadCountBadgeCaughtUp: {
    backgroundColor: 'rgba(185, 245, 208, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(185, 245, 208, 0.3)',
  },
  unreadCountText: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  unreadCountTextCaughtUp: {
    color: ColorTokens.brand.accent,
  },
  headerTitle: {
    color: ColorTokens.text.inverse,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    color: ColorTokens.brand.accent,
    fontSize: 13,
    fontWeight: '500',
    marginTop: 4,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 18,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 14,
  },
  prototypeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  prototypeIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prototypeStripText: {
    flex: 1,
    color: ColorTokens.text.secondary,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  actionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  actionPillDisabled: {
    backgroundColor: ColorTokens.surface.cardElevated,
    opacity: 0.65,
  },
  preferencesPill: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderColor: ColorTokens.brand.accent,
  },
  actionPillText: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  actionPillTextDisabled: {
    color: ColorTokens.text.muted,
  },
  actionPillSecondaryText: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  actionPillDangerText: {
    color: ColorTokens.brand.highlightDeep,
    fontSize: 12.5,
    fontWeight: '700',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  feedbackBannerText: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  inlineErrorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inlineErrorTextRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineErrorText: {
    flex: 1,
    color: ColorTokens.brand.highlightDeep,
    fontSize: 12.5,
    fontWeight: '600',
  },
  retrySmallBtn: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  retrySmallBtnText: {
    color: ColorTokens.brand.highlightDeep,
    fontSize: 12,
    fontWeight: '700',
  },
  sectionBlock: {
    gap: 10,
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionCountPill: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
  },
  sectionCountText: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  sectionCards: {
    gap: 10,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
  },
  cardUnread: {
    backgroundColor: '#F3FCF7',
    borderColor: '#98E6BC',
  },
  cardRead: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderColor: ColorTokens.surface.divider,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 5,
  },
  cardMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  typeLabel: {
    color: ColorTokens.brand.primary,
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  sampleTag: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    borderRadius: Radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  sampleTagText: {
    color: ColorTokens.text.muted,
    fontSize: 10,
    fontWeight: '700',
  },
  unreadIndicatorWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ColorTokens.brand.accent,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: ColorTokens.feedback.success,
  },
  unreadPillText: {
    color: ColorTokens.brand.primary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  readPill: {
    backgroundColor: ColorTokens.surface.cardElevated,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  readPillText: {
    color: ColorTokens.text.muted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 15,
    lineHeight: 20,
    color: ColorTokens.brand.textPrimary,
  },
  cardTitleUnread: {
    fontWeight: '800',
  },
  cardTitleRead: {
    fontWeight: '600',
  },
  cardMessage: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 19,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  timestampText: {
    color: ColorTokens.text.muted,
    fontSize: 11.5,
    fontWeight: '500',
  },
  cardActionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  markSingleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: '#98E6BC',
    borderRadius: Radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  markSingleBtnText: {
    color: ColorTokens.brand.primary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  trackHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  trackHintText: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  stateCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingVertical: 30,
    paddingHorizontal: 22,
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  errorIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  stateSub: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 320,
  },
  skeletonList: {
    width: '100%',
    gap: 10,
    marginTop: 8,
  },
  skeletonCard: {
    width: '100%',
    height: 74,
    borderRadius: Radii.md,
    backgroundColor: ColorTokens.surface.cardElevated,
  },
  emptyActionsWrap: {
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    width: '100%',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ColorTokens.brand.primary,
    borderRadius: Radii.pill,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  primaryBtnText: {
    color: ColorTokens.text.inverse,
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
    borderRadius: Radii.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  secondaryBtnText: {
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.84,
  },
});

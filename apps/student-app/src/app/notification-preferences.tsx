import type { NotificationPreferenceKey } from '@quickbite/shared';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import { useAuth } from '@/state/auth-context';
import { useNotifications } from '@/state/notification-context';

interface PreferenceOption {
  readonly key: NotificationPreferenceKey;
  readonly label: string;
  readonly description: string;
  readonly icon: AppIconName;
  readonly defaultLabel: string;
}

const ORDER_PREFERENCE_OPTIONS: readonly PreferenceOption[] = [
  {
    key: 'orderPlaced',
    label: 'Order placed',
    description: 'Confirmation when your campus pickup order is submitted.',
    icon: 'receipt',
    defaultLabel: 'Default ON',
  },
  {
    key: 'orderAccepted',
    label: 'Order accepted',
    description: 'Alert when the canteen counter accepts your order.',
    icon: 'checkCircle',
    defaultLabel: 'Default ON',
  },
  {
    key: 'orderPreparing',
    label: 'Preparing',
    description: 'Update when the kitchen starts preparing your meal.',
    icon: 'clock',
    defaultLabel: 'Default ON',
  },
  {
    key: 'orderReady',
    label: 'Ready for pickup',
    description: 'High-priority alert when your pickup token is ready at the counter.',
    icon: 'bag',
    defaultLabel: 'Default ON',
  },
  {
    key: 'orderCompleted',
    label: 'Completed',
    description: 'Receipt summary after your order is picked up.',
    icon: 'doneAll',
    defaultLabel: 'Default ON',
  },
  {
    key: 'orderCancelledOrRejected',
    label: 'Cancelled or rejected',
    description: 'Notice if you cancel an order or a counter declines an item.',
    icon: 'error',
    defaultLabel: 'Default ON',
  },
];

const GENERAL_PREFERENCE_OPTIONS: readonly PreferenceOption[] = [
  {
    key: 'generalAnnouncements',
    label: 'General announcements',
    description: 'Campus canteen operating hours, holiday closures, and notices.',
    icon: 'campaign',
    defaultLabel: 'Default ON',
  },
  {
    key: 'promotionalOffers',
    label: 'Promotional offers',
    description: 'Optional campus meal combos and seasonal specials.',
    icon: 'tag',
    defaultLabel: 'Default OFF',
  },
];

interface PreferenceSectionCardProps {
  readonly title: string;
  readonly subtitle: string;
  readonly options: readonly PreferenceOption[];
  readonly values: Record<NotificationPreferenceKey, boolean>;
  readonly disabled?: boolean;
  readonly onToggle: (key: NotificationPreferenceKey, nextValue: boolean) => void;
}

function PreferenceSectionCard({
  title,
  subtitle,
  options,
  values,
  disabled = false,
  onToggle,
}: PreferenceSectionCardProps) {
  return (
    <View style={styles.sectionWrap}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSub}>{subtitle}</Text>
      </View>

      <View style={styles.card}>
        {options.map((option, idx) => {
          const isEnabled = values[option.key];
          return (
            <View
              key={option.key}
              style={[
                styles.prefRow,
                idx < options.length - 1 && styles.rowDivider,
              ]}>
              <View
                style={[
                  styles.prefIconBox,
                  !isEnabled && styles.prefIconBoxMuted,
                ]}>
                <AppIcon
                  name={option.icon}
                  size={18}
                  color={
                    isEnabled
                      ? ColorTokens.brand.primary
                      : ColorTokens.text.muted
                  }
                />
              </View>

              <View style={styles.prefTextWrap}>
                <View style={styles.prefTitleRow}>
                  <Text style={styles.prefLabel}>{option.label}</Text>
                  <Text style={styles.defaultTag}>{option.defaultLabel}</Text>
                </View>
                <Text style={styles.prefDesc}>{option.description}</Text>
              </View>

              <Switch
                value={isEnabled}
                disabled={disabled}
                onValueChange={(nextValue) => onToggle(option.key, nextValue)}
                trackColor={{
                  false: ColorTokens.surface.divider,
                  true: ColorTokens.brand.primary,
                }}
                thumbColor={isEnabled ? ColorTokens.brand.accent : '#FFFFFF'}
                ios_backgroundColor={ColorTokens.surface.divider}
                accessibilityRole="switch"
                accessibilityLabel={option.label}
                accessibilityState={{ checked: isEnabled }}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default function NotificationPreferencesScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated, status } = useAuth();
  const {
    preferences,
    pushPrepStatus,
    isLoading,
    error,
    lastSyncLabel,
    refreshNotifications,
    updatePreference,
    resetPreferences,
  } = useNotifications();

  const [resetFeedback, setResetFeedback] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile' as Href);
    }
  };

  const handleToggle = (key: NotificationPreferenceKey, nextValue: boolean) => {
    if (!isAuthenticated) return;
    setResetFeedback(null);
    void updatePreference(key, nextValue);
  };

  const handleResetDefaults = async () => {
    if (!isAuthenticated || isResetting) return;
    setIsResetting(true);
    setResetFeedback(null);
    try {
      await resetPreferences();
      setResetFeedback('Notification preferences restored to defaults.');
    } finally {
      setIsResetting(false);
    }
  };

  const showSignInRequired = status !== 'restoring' && !isAuthenticated;
  const headerBadgeText = showSignInRequired ? 'Sign In Required' : lastSyncLabel;

  return (
    <View style={styles.screen}>
      {/* Deep Teal Brand Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <View style={styles.decorCircle} pointerEvents="none" />

        <View style={styles.headerTopRow}>
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <AppIcon name="back" size={20} color="#FAF9F4" />
          </Pressable>

          <View style={styles.headerBadge}>
            <Text style={styles.headerBadgeText}>{headerBadgeText}</Text>
          </View>
        </View>

        <Text style={styles.headerTitle}>Notification Preferences</Text>
        <Text style={styles.headerSubtitle}>
          Choose which live campus order and announcement alerts are delivered to your account
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {/* Honest Sync Status Banner */}
          <View style={styles.prototypeBanner}>
            <View style={styles.prototypeIconBox}>
              <AppIcon
                name="sliders"
                size={17}
                color={ColorTokens.brand.primary}
              />
            </View>
            <Text style={styles.prototypeBannerText}>
              {showSignInRequired
                ? 'Sign in required — notification preferences are stored per student account in Supabase.'
                : 'Live in-app notifications synced via Supabase Realtime. Push delivery awaits FCM/APNs credentials.'}
            </Text>
          </View>

          {/* Dedicated Push Status Summary Card */}
          <View style={styles.pushCard}>
            <View style={styles.pushCardHeader}>
              <View style={styles.pushTitleGroup}>
                <View style={styles.pushIconCircle}>
                  <AppIcon
                    name="notificationsOff"
                    size={18}
                    color={ColorTokens.brand.primary}
                  />
                </View>
                <View style={styles.pushTitleWrap}>
                  <Text style={styles.pushTitle}>Push Delivery Status</Text>
                  <Text style={styles.pushMeta}>
                    {pushPrepStatus.schemaReady
                      ? 'DB schema ready • FCM/APNs credentials deferred'
                      : 'Permissions not requested • Push deferred'}
                  </Text>
                </View>
              </View>

              <View style={styles.pushStatusPill}>
                <Text style={styles.pushStatusPillText}>
                  {pushPrepStatus.isConfigured ? 'Active' : 'Push Deferred'}
                </Text>
              </View>
            </View>

            <Text style={styles.pushMessage}>{pushPrepStatus.statusMessage}</Text>
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <AppIcon
                name="error"
                size={16}
                color={ColorTokens.brand.highlightDeep}
              />
              <Text style={styles.errorBannerText}>{error}</Text>
              {isAuthenticated ? (
                <Pressable
                  onPress={() => {
                    setResetFeedback(null);
                    void refreshNotifications();
                  }}
                  style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Retry loading preferences">
                  <Text style={styles.retryBtnText}>Retry</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {!error && resetFeedback ? (
            <View style={styles.feedbackBanner}>
              <AppIcon
                name="checkCircle"
                size={16}
                color={ColorTokens.brand.primary}
              />
              <Text style={styles.feedbackBannerText}>{resetFeedback}</Text>
            </View>
          ) : null}

          {showSignInRequired ? (
            <View style={styles.signInCard}>
              <View style={styles.signInIconCircle}>
                <AppIcon
                  name="shield"
                  size={24}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <Text style={styles.signInTitle}>Sign in to manage preferences</Text>
              <Text style={styles.signInDesc}>
                Sign in with your student account to customize which order updates and campus announcements are saved to Supabase.
              </Text>
              <Pressable
                onPress={() => router.push('/(auth)/login' as Href)}
                style={({ pressed }) => [styles.signInBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Sign In">
                <Text style={styles.signInBtnText}>Sign In</Text>
              </Pressable>
            </View>
          ) : isLoading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="small" color={ColorTokens.brand.primary} />
              <Text style={styles.loadingText}>Loading your saved preferences...</Text>
            </View>
          ) : (
            <>
              {/* Order Notifications */}
              <PreferenceSectionCard
                title="Order Notifications"
                subtitle="Status transitions from placement through counter pickup"
                options={ORDER_PREFERENCE_OPTIONS}
                values={preferences}
                disabled={isResetting}
                onToggle={handleToggle}
              />

              {/* General & Promotional Notifications */}
              <PreferenceSectionCard
                title="General & Promotional Notifications"
                subtitle="Campus canteen updates and optional meal offers"
                options={GENERAL_PREFERENCE_OPTIONS}
                values={preferences}
                disabled={isResetting}
                onToggle={handleToggle}
              />

              {/* Reset to Defaults */}
              <Pressable
                onPress={() => void handleResetDefaults()}
                disabled={isResetting}
                style={({ pressed }) => [
                  styles.resetBtn,
                  isResetting && styles.resetBtnDisabled,
                  pressed && !isResetting && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Reset to Defaults">
                <AppIcon
                  name="refresh"
                  size={18}
                  color={ColorTokens.brand.primary}
                />
                <Text style={styles.resetBtnText}>
                  {isResetting ? 'Restoring Defaults...' : 'Reset to Defaults'}
                </Text>
              </Pressable>
            </>
          )}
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
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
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
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadge: {
    backgroundColor: 'rgba(185, 245, 208, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(185, 245, 208, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  headerBadgeText: {
    color: ColorTokens.brand.accent,
    fontSize: 11,
    fontWeight: '700',
  },
  headerTitle: {
    color: '#FAF9F4',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    color: 'rgba(250, 249, 244, 0.84)',
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 4,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 16,
  },
  prototypeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
    borderRadius: Radii.md,
    padding: 13,
  },
  prototypeIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  prototypeBannerText: {
    flex: 1,
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  pushCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 10,
  },
  pushCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pushTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pushIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: ColorTokens.surface.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pushTitleWrap: {
    flex: 1,
    gap: 2,
  },
  pushTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  pushMeta: {
    color: ColorTokens.text.secondary,
    fontSize: 12,
    fontWeight: '600',
  },
  pushStatusPill: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  pushStatusPillText: {
    color: ColorTokens.text.secondary,
    fontSize: 11,
    fontWeight: '700',
  },
  pushMessage: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FCECE9',
    borderWidth: 1,
    borderColor: '#F7C6BE',
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorBannerText: {
    flex: 1,
    color: ColorTokens.brand.highlightDeep,
    fontSize: 12.5,
    fontWeight: '600',
  },
  retryBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F2A99F',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  retryBtnText: {
    color: ColorTokens.brand.highlightDeep,
    fontSize: 12,
    fontWeight: '700',
  },
  signInCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 10,
  },
  signInIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  signInTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  signInDesc: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 320,
  },
  signInBtn: {
    marginTop: 6,
    backgroundColor: ColorTokens.brand.primary,
    borderRadius: Radii.pill,
    paddingHorizontal: 24,
    paddingVertical: 11,
  },
  signInBtnText: {
    color: ColorTokens.text.inverse,
    fontSize: 14,
    fontWeight: '700',
  },
  loadingCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingVertical: 24,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  resetBtnDisabled: {
    opacity: 0.6,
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
    paddingVertical: 10,
  },
  feedbackBannerText: {
    flex: 1,
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  sectionWrap: {
    gap: 8,
  },
  sectionHeader: {
    gap: 2,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  sectionSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
  },
  card: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    overflow: 'hidden',
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  prefIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefIconBoxMuted: {
    backgroundColor: ColorTokens.surface.cardElevated,
  },
  prefTextWrap: {
    flex: 1,
    gap: 3,
  },
  prefTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  prefLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  defaultTag: {
    color: ColorTokens.text.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  prefDesc: {
    color: ColorTokens.text.secondary,
    fontSize: 12,
    lineHeight: 17,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: ColorTokens.brand.primary,
    borderRadius: Radii.md,
    paddingVertical: 13,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  resetBtnText: {
    color: ColorTokens.brand.primary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.82,
  },
});

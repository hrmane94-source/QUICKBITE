import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import {
  BottomTabInset,
  ColorTokens,
  MaxContentWidth,
  Radii,
} from '@/constants/theme';
import {
  getAvatarAccentPreset,
  getStudentInitials,
  useAuth,
} from '@/state/auth-context';
import { useCart } from '@/state/cart-context';
import { useNotifications } from '@/state/notification-context';

interface DashboardRowProps {
  icon: AppIconName;
  title: string;
  subtitle: string;
  onPress: () => void;
  accessibilityLabel: string;
  badgeText?: string;
  badgeVariant?: 'flame' | 'blush';
  showDivider?: boolean;
}

function DashboardRow({
  icon,
  title,
  subtitle,
  onPress,
  accessibilityLabel,
  badgeText,
  badgeVariant = 'blush',
  showDivider = false,
}: DashboardRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        showDivider && styles.rowDivider,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}>
      <View style={styles.rowIconBox}>
        <AppIcon name={icon} size={18} color={ColorTokens.brand.primary} />
      </View>

      <View style={styles.rowTextWrap}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSub} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>

      {badgeText ? (
        <View
          style={[
            styles.rowBadge,
            badgeVariant === 'flame'
              ? styles.rowBadgeFlame
              : styles.rowBadgeBlush,
          ]}>
          <Text
            style={[
              styles.rowBadgeText,
              badgeVariant === 'flame'
                ? styles.rowBadgeTextFlame
                : styles.rowBadgeTextBlush,
            ]}>
            {badgeText}
          </Text>
        </View>
      ) : null}

      <AppIcon
        name="chevronRight"
        size={18}
        color={ColorTokens.text.secondary}
      />
    </Pressable>
  );
}

function confirmLogoutAction(
  isAuthenticated: boolean,
  onConfirm: () => void
): void {
  const title = 'Sign out of QuickBite?';
  const message = isAuthenticated
    ? 'Signing out clears your active session on this device. You will need to sign in again before placing orders.'
    : 'No live account session is active. Return to the Welcome screen?';

  if (Platform.OS === 'web') {
    const confirmed =
      typeof window !== 'undefined' && typeof window.confirm === 'function'
        ? window.confirm(`${title}\n\n${message}`)
        : true;
    if (confirmed) {
      onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign Out', style: 'destructive', onPress: onConfirm },
  ]);
}

function showStatusMessage(title: string, message: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(`${title}\n\n${message}`);
    }
    return;
  }
  Alert.alert(title, message);
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const {
    user,
    selectedCollegeId,
    prototypeProfile,
    avatarColorId,
    isAuthenticated,
    isLoading,
    signOut,
    resetPrototypeProfile,
  } = useAuth();
  const { selectedCampusId, getCampusById } = useCart();
  const notifications = useNotifications();

  const [logoutFeedback, setLogoutFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const unreadCount =
    typeof notifications?.unreadCount === 'number' &&
    notifications.unreadCount > 0
      ? notifications.unreadCount
      : 0;

  const campus = getCampusById(selectedCollegeId ?? selectedCampusId);
  const displayName = user?.displayName ?? prototypeProfile.displayName;
  const displayEmail =
    user?.email ?? user?.phoneNumber ?? prototypeProfile.email;
  const initials = getStudentInitials(displayName);
  const avatarPreset = getAvatarAccentPreset(
    isAuthenticated ? avatarColorId : prototypeProfile.avatarColorId
  );

  const accountStatusLabel = isAuthenticated
    ? 'Member • Signed In'
    : 'Dev Preview • Not Signed In';

  const handleLogoutPress = () => {
    confirmLogoutAction(isAuthenticated, async () => {
      const result = await signOut();
      setLogoutFeedback(result);
      if (result.ok) {
        router.replace('/(auth)/welcome' as Href);
      } else {
        showStatusMessage('Sign-Out Error', result.message);
      }
    });
  };

  return (
    <View style={styles.screen}>
      {/* Flame-Red Hero Header */}
      <View
        style={[
          styles.heroHeader,
          { paddingTop: Math.max(insets.top + 12, 22) },
        ]}>
        <View style={styles.heroDecorTop} pointerEvents="none" />
        <View style={styles.heroDecorBottom} pointerEvents="none" />

        <View style={styles.heroInner}>
          <View style={styles.heroTopBar}>
            <View style={styles.statusPill}>
              <View
                style={[
                  styles.statusDot,
                  isAuthenticated
                    ? styles.statusDotOnline
                    : styles.statusDotPreview,
                ]}
              />
              <Text style={styles.statusPillText}>{accountStatusLabel}</Text>
            </View>

            <Pressable
              onPress={() => router.push('/edit-profile' as Href)}
              style={({ pressed }) => [
                styles.editPillBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Edit Profile">
              <AppIcon
                name="edit"
                size={14}
                color={ColorTokens.brand.primaryDark}
              />
              <Text style={styles.editPillText}>Edit</Text>
            </Pressable>
          </View>

          <View style={styles.heroIdentityRow}>
            <View
              style={[
                styles.avatarCircle,
                {
                  backgroundColor: avatarPreset.backgroundColor,
                  borderColor: avatarPreset.ringColor,
                },
              ]}>
              <Text
                style={[styles.avatarInitials, { color: avatarPreset.textColor }]}>
                {initials}
              </Text>
            </View>

            <View style={styles.heroTextCol}>
              <Text style={styles.heroName} numberOfLines={2}>
                {displayName}
              </Text>
              <Text style={styles.heroEmail} numberOfLines={1}>
                {displayEmail}
              </Text>
              <View style={styles.heroCampusRow}>
                <AppIcon
                  name="school"
                  size={13}
                  color={ColorTokens.text.inverse}
                />
                <Text style={styles.heroCampusText} numberOfLines={1}>
                  {campus.name}
                </Text>
              </View>
            </View>
          </View>

          {!isAuthenticated ? (
            <View style={styles.sampleNoticeStrip}>
              <AppIcon
                name="shield"
                size={13}
                color={ColorTokens.brand.accent}
              />
              <Text style={styles.sampleNoticeStripText}>
                Sample / Prototype Preview — no live account session is active
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + BottomTabInset + 16, 40) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {/* 1. Personal Information */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>1. Personal Information</Text>
            <View style={styles.card}>
              <DashboardRow
                icon="edit"
                title="Edit Profile"
                subtitle={
                  isAuthenticated
                    ? `${displayName} • ${displayEmail}`
                    : `${displayName} • Dev preview only${
                        prototypeProfile.updatedAtLabel
                          ? ` • Edited at ${prototypeProfile.updatedAtLabel}`
                          : ''
                      }`
                }
                onPress={() => router.push('/edit-profile' as Href)}
                accessibilityLabel="Edit Personal Information"
                badgeText={!isAuthenticated ? 'Preview' : undefined}
                badgeVariant="blush"
              />
            </View>
          </View>

          {/* 2. My College */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>2. My College</Text>
            <View style={styles.campusCard}>
              <View style={styles.campusTopRow}>
                <View style={styles.campusIconBox}>
                  <AppIcon
                    name="location"
                    size={20}
                    color={ColorTokens.brand.primary}
                  />
                </View>
                <View style={styles.campusTextWrap}>
                  <Text style={styles.campusBadgeText}>
                    {isAuthenticated ? 'Active Campus' : 'Selected Campus'}
                  </Text>
                  <Text style={styles.campusName}>{campus.name}</Text>
                  <Text style={styles.campusMeta}>
                    {campus.shortLabel} • {campus.city}, {campus.state}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/(auth)/select-college',
                    params: { next: 'home' },
                  } as Href)
                }
                style={({ pressed }) => [
                  styles.switchCampusBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Switch Campus">
                <AppIcon
                  name="school"
                  size={16}
                  color={ColorTokens.brand.primaryDark}
                />
                <Text style={styles.switchCampusText}>Switch Campus</Text>
                <AppIcon
                  name="chevronRight"
                  size={16}
                  color={ColorTokens.brand.primaryDark}
                />
              </Pressable>
            </View>
          </View>

          {/* 3. Notifications & Preferences */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>
              3. Notifications & Preferences
            </Text>
            <View style={styles.card}>
              <DashboardRow
                icon="bell"
                title="Notifications"
                subtitle={
                  unreadCount > 0
                    ? `${unreadCount} unread campus order or canteen alert${unreadCount === 1 ? '' : 's'}`
                    : 'View order status alerts and campus announcements'
                }
                onPress={() => router.push('/notifications' as Href)}
                accessibilityLabel="Open Notifications"
                badgeText={unreadCount > 0 ? `${unreadCount} new` : undefined}
                badgeVariant="flame"
                showDivider
              />
              <DashboardRow
                icon="sliders"
                title="Notification Preferences"
                subtitle="Configure order alerts, pickup reminders & promo toggles"
                onPress={() => router.push('/notification-preferences' as Href)}
                accessibilityLabel="Open Notification Preferences"
              />
            </View>
          </View>

          {/* 4. Help & Support */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>4. Help & Support</Text>
            <View style={styles.card}>
              <DashboardRow
                icon="ticket"
                title="Help & Support"
                subtitle="Pickup flow guide, cancellation rules & support status"
                onPress={() => router.push('/help' as Href)}
                accessibilityLabel="Help and Support"
              />
            </View>
          </View>

          {/* 5. Terms & Privacy */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>5. Terms & Privacy</Text>
            <View style={styles.card}>
              <DashboardRow
                icon="receipt"
                title="Terms of Service (Draft)"
                subtitle="Campus pilot scope, cart & pre-preparation cancellation notice"
                onPress={() => router.push('/legal/terms' as Href)}
                accessibilityLabel="Terms of Service (Draft)"
                showDivider
              />
              <DashboardRow
                icon="shield"
                title="Privacy Policy (Draft)"
                subtitle="Prototype data status & planned S5 data minimization"
                onPress={() => router.push('/legal/privacy' as Href)}
                accessibilityLabel="Privacy Policy (Draft)"
              />
            </View>
          </View>

          {/* 6. Account Settings */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>6. Account Settings</Text>
            <View style={styles.card}>
              <DashboardRow
                icon="settings"
                title="Account Settings"
                subtitle="Security status, session controls & account deletion"
                onPress={() => router.push('/account-settings' as Href)}
                accessibilityLabel="Open Account Settings"
                showDivider={!isAuthenticated}
              />
              {!isAuthenticated ? (
                <DashboardRow
                  icon="lock"
                  title="Sign In / Create Account"
                  subtitle="Open QuickBite welcome, sign in, and registration screens"
                  onPress={() => router.push('/(auth)/welcome' as Href)}
                  accessibilityLabel="Sign In or Create Account"
                />
              ) : null}
            </View>
          </View>

          {/* 7. Logout */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>7. Logout</Text>
            <Pressable
              onPress={handleLogoutPress}
              disabled={isLoading}
              style={({ pressed }) => [
                styles.logoutCard,
                isLoading && styles.disabled,
                pressed && !isLoading && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Logout">
              <View style={styles.logoutIconBox}>
                {isLoading ? (
                  <ActivityIndicator
                    size="small"
                    color={ColorTokens.brand.highlightDeep}
                  />
                ) : (
                  <AppIcon
                    name="logout"
                    size={20}
                    color={ColorTokens.brand.highlightDeep}
                  />
                )}
              </View>

              <View style={styles.rowTextWrap}>
                <Text style={styles.logoutTitle}>Logout</Text>
                <Text style={styles.logoutSub}>
                  {isAuthenticated
                    ? 'End your active QuickBite student session'
                    : 'Exit developer preview to Welcome screen'}
                </Text>
              </View>

              <AppIcon
                name="chevronRight"
                size={18}
                color={ColorTokens.brand.highlightDeep}
              />
            </Pressable>

            {logoutFeedback ? (
              <View
                style={[
                  styles.feedbackBanner,
                  logoutFeedback.ok
                    ? styles.feedbackBannerOk
                    : styles.feedbackBannerNotice,
                ]}>
                <AppIcon
                  name={logoutFeedback.ok ? 'checkCircle' : 'error'}
                  size={17}
                  color={
                    logoutFeedback.ok
                      ? ColorTokens.brand.primary
                      : ColorTokens.brand.highlightDeep
                  }
                />
                <Text
                  style={[
                    styles.feedbackBannerText,
                    logoutFeedback.ok
                      ? styles.feedbackBannerTextOk
                      : styles.feedbackBannerTextNotice,
                  ]}>
                  {logoutFeedback.message}
                </Text>
              </View>
            ) : null}
          </View>

          {__DEV__ && !isAuthenticated ? (
            <View style={styles.devPreviewCard}>
              <View style={styles.devHeaderRow}>
                <Text style={styles.devBadgeText}>Developer Preview (__DEV__)</Text>
                {prototypeProfile.updatedAtLabel ? (
                  <Pressable
                    onPress={resetPrototypeProfile}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Reset Sample Profile">
                    <Text style={styles.devResetLink}>Reset Sample</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.devSubText}>
                You are browsing in unauthenticated developer preview. Sign in
                via Welcome to place live canteen orders.
              </Text>
            </View>
          ) : null}

          <Text style={styles.versionFooter}>
            QuickBite Student App • Campus Pilot
          </Text>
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
  heroHeader: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    position: 'relative',
  },
  heroDecorTop: {
    position: 'absolute',
    right: -40,
    top: -32,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255, 232, 230, 0.12)',
  },
  heroDecorBottom: {
    position: 'absolute',
    left: -52,
    bottom: -54,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(166, 30, 30, 0.28)',
  },
  heroInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 14,
  },
  heroTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(166, 30, 30, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 230, 0.35)',
    borderRadius: Radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
    flexShrink: 1,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusDotOnline: {
    backgroundColor: '#86EFAC',
  },
  statusDotPreview: {
    backgroundColor: '#FDE68A',
  },
  statusPillText: {
    color: ColorTokens.text.inverse,
    fontSize: 11.5,
    fontWeight: '700',
  },
  editPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ColorTokens.brand.accent,
    borderRadius: Radii.pill,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  editPillText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 12.5,
    fontWeight: '800',
  },
  heroIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  heroTextCol: {
    flex: 1,
    gap: 3,
  },
  heroName: {
    color: ColorTokens.text.inverse,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroEmail: {
    color: 'rgba(250, 249, 244, 0.92)',
    fontSize: 13,
    fontWeight: '500',
  },
  heroCampusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  heroCampusText: {
    flex: 1,
    color: ColorTokens.text.inverse,
    fontSize: 12.5,
    fontWeight: '700',
  },
  sampleNoticeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(166, 30, 30, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 230, 0.24)',
    borderRadius: Radii.md,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  sampleNoticeStripText: {
    flex: 1,
    color: ColorTokens.text.inverse,
    fontSize: 11.5,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 16,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginLeft: 2,
  },
  card: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  rowIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextWrap: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  rowSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  rowBadge: {
    borderRadius: Radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  rowBadgeFlame: {
    backgroundColor: '#FFE8E6',
    borderWidth: 1,
    borderColor: ColorTokens.brand.highlight,
  },
  rowBadgeBlush: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
  },
  rowBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  rowBadgeTextFlame: {
    color: ColorTokens.brand.primaryDark,
  },
  rowBadgeTextBlush: {
    color: ColorTokens.brand.primaryDark,
  },
  campusCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 15,
    gap: 12,
  },
  campusTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  campusIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  campusTextWrap: {
    flex: 1,
    gap: 2,
  },
  campusBadgeText: {
    color: ColorTokens.brand.primary,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  campusName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  campusMeta: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
  },
  switchCampusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
    borderRadius: Radii.md,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  switchCampusText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 14,
    fontWeight: '800',
  },
  logoutCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1.2,
    borderColor: '#FAD4CE',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoutIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFF0ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutTitle: {
    color: ColorTokens.brand.highlightDeep,
    fontSize: 15.5,
    fontWeight: '800',
  },
  logoutSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 12,
  },
  feedbackBannerOk: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderColor: ColorTokens.brand.accentBorder,
  },
  feedbackBannerNotice: {
    backgroundColor: '#FFF5F3',
    borderColor: '#F5C2B8',
  },
  feedbackBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  feedbackBannerTextOk: {
    color: ColorTokens.brand.primaryDark,
  },
  feedbackBannerTextNotice: {
    color: ColorTokens.brand.highlightDeep,
  },
  devPreviewCard: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 13,
    gap: 5,
  },
  devHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  devBadgeText: {
    color: ColorTokens.text.muted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  devResetLink: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  devSubText: {
    color: ColorTokens.text.secondary,
    fontSize: 12,
    lineHeight: 17,
  },
  versionFooter: {
    color: ColorTokens.text.muted,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 4,
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.84,
  },
});

import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { PrimaryAuthButton } from '@/components/auth';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import { type AuthActionResult, useAuth } from '@/state/auth-context';

function confirmLogout(onConfirm: () => void): void {
  const title = 'Sign out of QuickBite?';
  const message =
    'In the live app, signing out clears your active session and requires re-authentication before placing orders. Proceed to check prototype sign-out status?';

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
    { text: 'Check Sign-Out Status', style: 'destructive', onPress: onConfirm },
  ]);
}

export default function AccountSettingsScreen() {
  const insets = useSafeAreaInsets();
  const {
    user,
    prototypeProfile,
    isAuthenticated,
    isLoading,
    authNotice,
    signOut,
    requestAccountDeletion,
  } = useAuth();

  const [logoutResult, setLogoutResult] = useState<AuthActionResult | null>(
    null
  );
  const [deletionResult, setDeletionResult] =
    useState<AuthActionResult | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile' as Href);
    }
  };

  const handleLogoutPress = () => {
    confirmLogout(async () => {
      const result = await signOut();
      setLogoutResult(result);
    });
  };

  const handleConfirmAccountDeletion = async () => {
    setIsDeleteModalOpen(false);
    const result = await requestAccountDeletion();
    setDeletionResult(result);
  };

  const statusText = isAuthenticated
    ? 'Signed In'
    : 'Prototype Preview • Not Signed In';

  const activeSignOutMessage = logoutResult?.message ?? null;
  const activeDeletionMessage = deletionResult?.message ?? null;

  return (
    <View style={styles.screen}>
      {/* Deep Teal Header */}
      <View
        style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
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
            <Text style={styles.headerBadgeText}>S5 Security Prep</Text>
          </View>
        </View>

        <Text style={styles.headerTitle}>Account Settings</Text>
        <Text style={styles.headerSubtitle}>
          Authentication status, sign-out controls, and account deletion
          preparation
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
          {/* Authentication & Session Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.iconBox}>
                <AppIcon
                  name={isAuthenticated ? 'verifiedUser' : 'shield'}
                  size={20}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <View style={styles.cardTitleWrap}>
                <Text style={styles.cardEyebrow}>
                  Authentication & Session
                </Text>
                <Text style={styles.cardTitle}>{statusText}</Text>
              </View>
            </View>

            <View style={styles.metaBox}>
              <Text style={styles.metaLabel}>Active Profile Context</Text>
              <Text style={styles.metaValue}>
                {user
                  ? `${user.displayName} (${user.email ?? user.phoneNumber ?? 'Verified'})`
                  : `${prototypeProfile.displayName} • ${prototypeProfile.email}`}
              </Text>
            </View>

            <Text style={styles.bodyText}>
              {isAuthenticated
                ? 'Your student account is connected to an active session.'
                : 'Supabase Authentication connects in milestone S5. Right now you are exploring in local prototype mode without an active session token.'}
            </Text>

            <PrimaryAuthButton
              title="Open Sign In / Welcome"
              variant="secondary"
              onPress={() => router.push('/(auth)/welcome' as Href)}
              accessibilityLabel="Open Sign In and Welcome screen"
            />
          </View>

          {/* Sign Out Section */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.iconBox}>
                <AppIcon
                  name="logout"
                  size={20}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <View style={styles.cardTitleWrap}>
                <Text style={styles.cardEyebrow}>Session Control</Text>
                <Text style={styles.cardTitle}>Sign Out</Text>
              </View>
            </View>

            <Text style={styles.bodyText}>
              Signing out ends your active student session on this device and
              requires re-authentication before placing campus canteen orders.
            </Text>

            <Pressable
              onPress={handleLogoutPress}
              disabled={isLoading}
              style={({ pressed }) => [
                styles.logoutBtn,
                isLoading && styles.disabled,
                pressed && !isLoading && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Logout">
              {isLoading ? (
                <ActivityIndicator
                  size="small"
                  color={ColorTokens.brand.primary}
                />
              ) : (
                <AppIcon
                  name="logout"
                  size={18}
                  color={ColorTokens.brand.primary}
                />
              )}
              <Text style={styles.logoutBtnText}>Logout</Text>
            </Pressable>

            {activeSignOutMessage || (!activeDeletionMessage && authNotice) ? (
              <View style={styles.statusBox}>
                <AppIcon
                  name="error"
                  size={17}
                  color={ColorTokens.brand.primary}
                />
                <Text style={styles.statusBoxText}>
                  {activeSignOutMessage ?? authNotice}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Danger Zone — Delete Account (Preparation Only) */}
          <View style={styles.dangerCard}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.dangerIconBox}>
                <AppIcon
                  name="trash"
                  size={20}
                  color={ColorTokens.brand.highlightDeep}
                />
              </View>
              <View style={styles.cardTitleWrap}>
                <Text style={styles.dangerEyebrow}>Danger Zone</Text>
                <Text style={styles.dangerTitle}>
                  Delete Account (Preparation Only)
                </Text>
              </View>
            </View>

            <Text style={styles.bodyText}>
              Once backend accounts are active, deleting your account permanently
              removes your profile information, notification preferences, and
              linked college credentials. Only completed order records required
              for legal or accounting compliance may be retained as applicable.
            </Text>

            <View style={styles.warningPill}>
              <AppIcon
                name="error"
                size={15}
                color={ColorTokens.brand.highlightDeep}
              />
              <Text style={styles.warningPillText}>
                Permanent action — cannot be undone once active in S5.
              </Text>
            </View>

            <View style={styles.boundaryNotice}>
              <Text style={styles.boundaryNoticeTitle}>
                Prototype Boundary Notice
              </Text>
              <Text style={styles.boundaryNoticeText}>
                Backend integration pending (S5): Account deletion will become
                available once the secure Supabase account system is connected.
                No data will be deleted now.
              </Text>
            </View>

            <Pressable
              onPress={() => setIsDeleteModalOpen(true)}
              disabled={isLoading}
              style={({ pressed }) => [
                styles.deleteBtn,
                isLoading && styles.disabled,
                pressed && !isLoading && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Request Account Deletion">
              <AppIcon
                name="trash"
                size={18}
                color={ColorTokens.text.inverse}
              />
              <Text style={styles.deleteBtnText}>Request Account Deletion</Text>
            </Pressable>

            {activeDeletionMessage ? (
              <View style={styles.deletionStatusBox}>
                <AppIcon
                  name={deletionResult?.ok ? 'checkCircle' : 'shield'}
                  size={17}
                  color={
                    deletionResult?.ok
                      ? ColorTokens.brand.primary
                      : ColorTokens.brand.highlightDeep
                  }
                />
                <Text style={styles.deletionStatusText}>
                  {activeDeletionMessage}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      {/* Confirmation Modal (No password prompt collected) */}
      <Modal
        visible={isDeleteModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsDeleteModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <AppIcon
                name="trash"
                size={24}
                color={ColorTokens.brand.highlightDeep}
              />
            </View>

            <Text style={styles.modalTitle}>Request Account Deletion?</Text>
            <Text style={styles.modalBody}>
              In the live S5 release, confirming deletes your profile,
              preferences, and linked college verification permanently.
            </Text>
            <Text style={styles.modalPrototypeNote}>
              Prototype mode: Supabase is not connected yet, so no local sample
              profile, cart, or notification data will be deleted.
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setIsDeleteModalOpen(false)}
                style={({ pressed }) => [
                  styles.modalCancelBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Cancel deletion request">
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>

              <Pressable
                onPress={handleConfirmAccountDeletion}
                style={({ pressed }) => [
                  styles.modalConfirmBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Confirm prototype deletion check">
                <Text style={styles.modalConfirmText}>Confirm Request</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    color: ColorTokens.brand.accent,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    marginTop: 4,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 16,
  },
  card: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleWrap: {
    flex: 1,
    gap: 2,
  },
  cardEyebrow: {
    color: ColorTokens.brand.primary,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cardTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '800',
  },
  metaBox: {
    backgroundColor: ColorTokens.brand.background,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 12,
    gap: 2,
  },
  metaLabel: {
    color: ColorTokens.text.muted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  metaValue: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  bodyText: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 20,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1.2,
    borderColor: ColorTokens.surface.divider,
    borderRadius: Radii.md,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  logoutBtnText: {
    color: ColorTokens.brand.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
    padding: 12,
  },
  statusBoxText: {
    flex: 1,
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  dangerCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1.4,
    borderColor: '#F5C2B8',
    padding: 16,
    gap: 12,
  },
  dangerIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FFF0ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerEyebrow: {
    color: ColorTokens.brand.highlightDeep,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  dangerTitle: {
    color: ColorTokens.brand.highlightDeep,
    fontSize: 16.5,
    fontWeight: '800',
  },
  warningPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF0ED',
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  warningPillText: {
    flex: 1,
    color: ColorTokens.brand.highlightDeep,
    fontSize: 12.5,
    fontWeight: '800',
  },
  boundaryNotice: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 12,
    gap: 3,
  },
  boundaryNoticeTitle: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  boundaryNoticeText: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ColorTokens.brand.highlightDeep,
    borderRadius: Radii.md,
    minHeight: 50,
    paddingHorizontal: 16,
  },
  deleteBtnText: {
    color: ColorTokens.text.inverse,
    fontSize: 15,
    fontWeight: '800',
  },
  deletionStatusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#FFF5F3',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: '#F5C2B8',
    padding: 12,
  },
  deletionStatusText: {
    flex: 1,
    color: ColorTokens.brand.highlightDeep,
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(13, 26, 25, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 20,
    gap: 12,
  },
  modalIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFF0ED',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  modalTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalBody: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
  },
  modalPrototypeNote: {
    backgroundColor: ColorTokens.brand.accentSoft,
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
    borderRadius: Radii.md,
    padding: 11,
    textAlign: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: Radii.md,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  modalConfirmBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: Radii.md,
    backgroundColor: ColorTokens.brand.highlightDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    color: ColorTokens.text.inverse,
    fontSize: 14.5,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.84,
  },
});

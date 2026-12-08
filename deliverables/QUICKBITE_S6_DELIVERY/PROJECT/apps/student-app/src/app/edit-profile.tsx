import { studentSchema } from '@quickbite/shared';
import { type Href, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import {
  AuthInput,
  CollegeSelectionCard,
  FormErrorMessage,
  PrimaryAuthButton,
} from '@/components/auth';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import {
  AVATAR_ACCENT_PRESETS,
  type AvatarColorId,
  getAvatarAccentPreset,
  getStudentInitials,
  useAuth,
} from '@/state/auth-context';
import { useCart } from '@/state/cart-context';

interface ProfileFormBaseline {
  displayName: string;
  collegeId: string;
  avatarColorId: AvatarColorId;
}

function navigateBackToProfile(): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/(tabs)/profile' as Href);
  }
}

function confirmDiscardChanges(onDiscard: () => void): void {
  const title = 'Discard unsaved changes?';
  const message =
    'You have unsaved edits in your profile preview. Leave without saving?';

  if (Platform.OS === 'web') {
    const confirmed =
      typeof window !== 'undefined' && typeof window.confirm === 'function'
        ? window.confirm(`${title}\n\n${message}`)
        : true;
    if (confirmed) {
      onDiscard();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'Keep Editing', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: onDiscard },
  ]);
}

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const {
    user,
    selectedCollegeId,
    prototypeProfile,
    avatarColorId: authAvatarColorId,
    isAuthenticated,
    isLoading,
    authError,
    updateProfile,
  } = useAuth();
  const {
    selectedCampusId,
    setSelectedCampusId,
    getActiveCampuses,
    getCampusById,
  } = useCart();

  const activeCampuses = useMemo(() => getActiveCampuses(), [getActiveCampuses]);

  const initialCollegeId = useMemo(() => {
    const candidate = getCampusById(selectedCollegeId ?? selectedCampusId);
    if (candidate.isActive) return candidate.id;
    return activeCampuses[0]?.id ?? candidate.id;
  }, [activeCampuses, getCampusById, selectedCampusId, selectedCollegeId]);

  const initialBaseline = useMemo<ProfileFormBaseline>(
    () => ({
      displayName: user?.displayName ?? prototypeProfile.displayName,
      collegeId: initialCollegeId,
      avatarColorId: isAuthenticated
        ? authAvatarColorId
        : prototypeProfile.avatarColorId,
    }),
    [
      authAvatarColorId,
      initialCollegeId,
      isAuthenticated,
      prototypeProfile.avatarColorId,
      prototypeProfile.displayName,
      user?.displayName,
    ]
  );

  const [baseline, setBaseline] = useState<ProfileFormBaseline>(initialBaseline);
  const [displayName, setDisplayName] = useState(initialBaseline.displayName);
  const [collegeId, setCollegeId] = useState(initialBaseline.collegeId);
  const [avatarColorId, setAvatarColorId] = useState<AvatarColorId>(
    initialBaseline.avatarColorId
  );

  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [collegeError, setCollegeError] = useState<string | undefined>(
    undefined
  );
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const readOnlyEmail =
    user?.email ?? user?.phoneNumber ?? prototypeProfile.email;

  const isDirty =
    displayName !== baseline.displayName ||
    collegeId !== baseline.collegeId ||
    avatarColorId !== baseline.avatarColorId;

  const handleAttemptLeave = useCallback(() => {
    if (!isDirty) {
      navigateBackToProfile();
      return;
    }
    confirmDiscardChanges(() => {
      navigateBackToProfile();
    });
  }, [isDirty]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (!isDirty) {
          return false;
        }
        handleAttemptLeave();
        return true;
      }
    );
    return () => subscription.remove();
  }, [handleAttemptLeave, isDirty]);

  const validateFullName = (rawName: string): string | undefined => {
    const trimmed = rawName.trim();
    if (!trimmed) {
      return 'Full name is required';
    }
    const parsed = studentSchema.shape.displayName.safeParse(trimmed);
    if (!parsed.success) {
      return (
        parsed.error.issues[0]?.message ??
        'Display name must be between 2 and 100 characters'
      );
    }
    return undefined;
  };

  const handleSave = async () => {
    if (isLoading) return;
    const trimmedName = displayName.trim();
    const nextNameError = validateFullName(displayName);
    const isValidCampus = activeCampuses.some((c) => c.id === collegeId);
    const nextCollegeError = isValidCampus
      ? undefined
      : 'Select an active campus to continue';

    setNameError(nextNameError);
    setCollegeError(nextCollegeError);

    if (nextNameError || nextCollegeError) {
      setSaveFeedback(null);
      return;
    }

    const result = await updateProfile({
      displayName: trimmedName,
      collegeId,
      avatarColorId,
    });

    if (!result.ok) {
      setSaveFeedback(null);
      return;
    }

    setSelectedCampusId(collegeId);
    setDisplayName(trimmedName);
    setBaseline({
      displayName: trimmedName,
      collegeId,
      avatarColorId,
    });
    setSaveFeedback(
      isAuthenticated
        ? 'Profile changes saved to your QuickBite account.'
        : 'Updated in local developer preview memory.'
    );
  };

  const previewPreset = getAvatarAccentPreset(avatarColorId);
  const previewInitials = getStudentInitials(
    displayName.trim() || baseline.displayName
  );
  const selectedCampus = getCampusById(collegeId);

  return (
    <View style={styles.screen}>
      {/* Flame-Red Header */}
      <View
        style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <View style={styles.decorCircle} pointerEvents="none" />

        <View style={styles.headerTopRow}>
          <Pressable
            onPress={handleAttemptLeave}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <AppIcon name="back" size={20} color="#FAF9F4" />
          </Pressable>

          <View style={styles.headerBadge}>
            <Text style={styles.headerBadgeText}>
              {isAuthenticated ? 'Account Profile' : 'Dev Preview'}
            </Text>
          </View>
        </View>

        <Text style={styles.headerTitle}>Edit Profile</Text>
        <Text style={styles.headerSubtitle}>
          {isAuthenticated
            ? 'Update your display name, avatar accent, and active campus'
            : 'Update your display details in developer preview'}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 28, 36) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.container}>
            {!isAuthenticated ? (
              <View style={styles.noticeBanner}>
                <View style={styles.noticeIconBox}>
                  <AppIcon
                    name="shield"
                    size={17}
                    color={ColorTokens.brand.primary}
                  />
                </View>
                <Text style={styles.noticeText}>
                  Developer preview mode: edits stay local until you sign in to
                  your QuickBite account.
                </Text>
              </View>
            ) : null}

            <FormErrorMessage message={authError} variant="banner" />

            {/* Save Confirmation Banner */}
            {saveFeedback ? (
              <View style={styles.successBanner}>
                <AppIcon
                  name="checkCircle"
                  size={18}
                  color={ColorTokens.brand.primary}
                />
                <Text style={styles.successBannerText}>{saveFeedback}</Text>
              </View>
            ) : null}

            {/* Live Avatar / Initials Preview + Accent Swatches */}
            <View style={styles.avatarCard}>
              <View style={styles.avatarPreviewRow}>
                <View
                  style={[
                    styles.avatarCircle,
                    {
                      backgroundColor: previewPreset.backgroundColor,
                      borderColor: previewPreset.ringColor,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.avatarInitials,
                      { color: previewPreset.textColor },
                    ]}>
                    {previewInitials}
                  </Text>
                </View>

                <View style={styles.avatarMeta}>
                  <Text style={styles.avatarPreviewName} numberOfLines={1}>
                    {displayName.trim() || 'Student Name'}
                  </Text>
                  <Text style={styles.avatarPreviewSub}>
                    {selectedCampus.shortLabel} • {previewPreset.label}
                  </Text>
                  <Text style={styles.avatarPhotoNote}>
                    Avatar accent and initials sync across your student profile
                  </Text>
                </View>
              </View>

              <View style={styles.swatchSection}>
                <Text style={styles.swatchLabel}>Avatar Accent Swatch</Text>
                <View style={styles.swatchRow}>
                  {AVATAR_ACCENT_PRESETS.map((preset) => {
                    const isSelected = avatarColorId === preset.id;
                    return (
                      <Pressable
                        key={preset.id}
                        onPress={() => {
                          setAvatarColorId(preset.id);
                          setSaveFeedback(null);
                        }}
                        style={({ pressed }) => [
                          styles.swatchPill,
                          isSelected && styles.swatchPillSelected,
                          pressed && styles.pressed,
                        ]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={`Select ${preset.label} avatar accent`}>
                        <View
                          style={[
                            styles.swatchDot,
                            {
                              backgroundColor: preset.backgroundColor,
                              borderColor: preset.ringColor,
                            },
                          ]}
                        />
                        <Text
                          style={[
                            styles.swatchText,
                            isSelected && styles.swatchTextSelected,
                          ]}>
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Form Card */}
            <View style={styles.formCard}>
              <AuthInput
                label="Full Name"
                icon="profile"
                value={displayName}
                onChangeText={(text) => {
                  setDisplayName(text);
                  if (nameError) {
                    setNameError(validateFullName(text));
                  }
                  if (saveFeedback) setSaveFeedback(null);
                }}
                placeholder="Enter your full name"
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={100}
                error={nameError}
                accessibilityLabel="Full Name"
              />

              {/* Read-only Locked Email */}
              <View style={styles.fieldGroup}>
                <View style={styles.readOnlyLabelRow}>
                  <Text style={styles.fieldLabel}>Email Address</Text>
                  <View style={styles.lockBadge}>
                    <AppIcon
                      name="lock"
                      size={11}
                      color={ColorTokens.brand.primary}
                    />
                    <Text style={styles.lockBadgeText}>Locked</Text>
                  </View>
                </View>

                <View style={styles.readOnlyBox}>
                  <AppIcon
                    name="mail"
                    size={18}
                    color={ColorTokens.text.muted}
                  />
                  <Text style={styles.readOnlyValue} numberOfLines={1}>
                    {readOnlyEmail}
                  </Text>
                  <AppIcon
                    name="lock"
                    size={16}
                    color={ColorTokens.text.muted}
                  />
                </View>

                <Text style={styles.helperText}>
                  Your verified account email cannot be edited here.
                </Text>
              </View>
            </View>

            {/* College Campus Picker */}
            <View style={styles.campusSection}>
              <View style={styles.campusHeader}>
                <Text style={styles.sectionTitle}>College Campus</Text>
                <Text style={styles.sectionSub}>
                  Choose an active campus for menus and pickup tokens
                </Text>
              </View>

              <View style={styles.campusList}>
                {activeCampuses.map((campus) => (
                  <CollegeSelectionCard
                    key={campus.id}
                    campus={campus}
                    selected={collegeId === campus.id}
                    onSelect={(selected) => {
                      setCollegeId(selected.id);
                      setCollegeError(undefined);
                      setSaveFeedback(null);
                    }}
                  />
                ))}
              </View>

              <FormErrorMessage message={collegeError} />
            </View>

            {/* Save & Cancel Actions */}
            <View style={styles.actionsBlock}>
              <PrimaryAuthButton
                title="Save Changes"
                onPress={() => void handleSave()}
                disabled={!isDirty || isLoading}
                loading={isLoading}
                accessibilityLabel="Save profile changes"
              />
              <PrimaryAuthButton
                title="Cancel"
                variant="secondary"
                onPress={handleAttemptLeave}
                accessibilityLabel="Cancel editing profile"
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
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
    backgroundColor: 'rgba(255, 232, 230, 0.12)',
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
    backgroundColor: 'rgba(166, 30, 30, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 230, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  headerBadgeText: {
    color: '#FAF9F4',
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
    color: 'rgba(250, 249, 244, 0.92)',
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    marginTop: 4,
  },
  scrollContent: {
    padding: 20,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 16,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
    padding: 13,
  },
  noticeIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: ColorTokens.surface.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeText: {
    flex: 1,
    color: ColorTokens.brand.primaryDark,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    borderWidth: 1.2,
    borderColor: ColorTokens.brand.primary,
    padding: 13,
  },
  successBannerText: {
    flex: 1,
    color: ColorTokens.brand.primaryDark,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18.5,
  },
  avatarCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 14,
  },
  avatarPreviewRow: {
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
  },
  avatarMeta: {
    flex: 1,
    gap: 2,
  },
  avatarPreviewName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '800',
  },
  avatarPreviewSub: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  avatarPhotoNote: {
    color: ColorTokens.text.muted,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 2,
  },
  swatchSection: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: ColorTokens.surface.divider,
  },
  swatchLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ColorTokens.brand.background,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  swatchPillSelected: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderColor: ColorTokens.brand.primary,
  },
  swatchDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  swatchText: {
    color: ColorTokens.text.secondary,
    fontSize: 12,
    fontWeight: '600',
  },
  swatchTextSelected: {
    color: ColorTokens.brand.primaryDark,
    fontWeight: '800',
  },
  formCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 16,
  },
  fieldGroup: {
    gap: 6,
  },
  readOnlyLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: 2,
  },
  fieldLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  lockBadgeText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 10.5,
    fontWeight: '700',
  },
  readOnlyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.md,
    borderWidth: 1.2,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  readOnlyValue: {
    flex: 1,
    color: ColorTokens.text.secondary,
    fontSize: 15,
    fontWeight: '500',
  },
  helperText: {
    color: ColorTokens.text.muted,
    fontSize: 12,
    lineHeight: 17,
    marginLeft: 2,
  },
  campusSection: {
    gap: 10,
  },
  campusHeader: {
    gap: 2,
    marginLeft: 2,
  },
  sectionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  sectionSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
  },
  campusList: {
    gap: 10,
  },
  actionsBlock: {
    gap: 10,
    marginTop: 4,
  },
  pressed: {
    opacity: 0.84,
  },
});

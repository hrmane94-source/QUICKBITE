import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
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
import {
  AuthHeader,
  AuthInput,
  FormErrorMessage,
  PasswordInput,
  PrimaryAuthButton,
} from '@/components/auth';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import { getCampusById } from '@/data/sample-catalog';
import { useAuth } from '@/state/auth-context';
import {
  registerFormSchema,
  validateWithSchema,
} from '@/utils/auth-validation';

type LegalDocKey = 'terms' | 'privacy';

const LEGAL_COPY: Record<
  LegalDocKey,
  { title: string; subtitle: string; body: string[] }
> = {
  terms: {
    title: 'Terms of Service',
    subtitle: 'QuickBite Student Ordering Prototype',
    body: [
      'QuickBite lets students pre-order meals and snacks from campus canteens and collect orders with a digital pickup token.',
      'Orders are subject to canteen availability and confirmation. Full legal terms will apply when live campus ordering opens in S5.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Data Minimization & Campus Privacy',
    body: [
      'We only ask for your full name, email address, and campus selection to personalize your canteen menu and pickup orders.',
      'QuickBite never collects Aadhaar numbers, government IDs, or unnecessary student IDs.',
      'Backend account creation is scheduled for Supabase Auth (S5); no user data is persisted in this prototype.',
    ],
  },
};

export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const {
    selectedCollegeId,
    register,
    isLoading,
    authError,
    clearFeedback,
  } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [legalDoc, setLegalDoc] = useState<LegalDocKey | null>(null);

  const selectedCampus = selectedCollegeId
    ? getCampusById(selectedCollegeId)
    : null;
  const activeDoc = legalDoc ? LEGAL_COPY[legalDoc] : null;

  useFocusEffect(
    useCallback(() => {
      clearFeedback();
    }, [clearFeedback])
  );

  useEffect(() => {
    if (selectedCollegeId && fieldErrors.collegeId) {
      setFieldErrors((prev) => ({ ...prev, collegeId: '' }));
    }
  }, [selectedCollegeId, fieldErrors.collegeId]);

  const handleBack = () => {
    clearFeedback();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/welcome');
    }
  };

  const handleOpenCollegeSelector = () => {
    clearFeedback();
    router.push('/(auth)/select-college');
  };

  const handleSubmit = async () => {
    if (isLoading) return;

    clearFeedback();
    const validation = validateWithSchema(registerFormSchema, {
      fullName,
      email,
      password,
      confirmPassword,
      collegeId: selectedCollegeId ?? '',
      acceptedTerms,
    });

    if (!validation.ok) {
      setFieldErrors({
        ...validation.fieldErrors,
        ...(selectedCollegeId
          ? {}
          : { collegeId: 'Please select your college campus' }),
      });
      return;
    }

    setFieldErrors({});
    const ok = await register({
      fullName: validation.data.fullName,
      email: validation.data.email,
      password: validation.data.password,
      collegeId: validation.data.collegeId,
    });

    if (ok) {
      router.replace('/(tabs)');
    }
  };

  return (
    <View style={styles.screen}>
      <AuthHeader
        title="Create Account"
        subtitle="Order ahead across Maharashtra campuses"
        onBackPress={handleBack}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 24, 32) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.formContainer}>
            <FormErrorMessage message={authError} variant="banner" />

            <View style={styles.fieldsCard}>
              <AuthInput
                label="Full Name"
                icon="profile"
                placeholder="Aarav Deshmukh"
                value={fullName}
                onChangeText={(value) => {
                  setFullName(value);
                  if (fieldErrors.fullName) {
                    setFieldErrors((prev) => ({ ...prev, fullName: '' }));
                  }
                }}
                error={fieldErrors.fullName}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
              />

              <AuthInput
                label="Email Address"
                icon="mail"
                placeholder="student@college.edu.in"
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: '' }));
                  }
                }}
                error={fieldErrors.email}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
              />

              <View style={styles.collegeFieldWrap}>
                <Text style={styles.fieldLabel}>College Campus</Text>
                <Pressable
                  onPress={handleOpenCollegeSelector}
                  style={({ pressed }) => [
                    styles.collegeCard,
                    Boolean(selectedCampus) && styles.collegeCardSelected,
                    Boolean(fieldErrors.collegeId) && styles.collegeCardError,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    selectedCampus
                      ? `Selected college: ${selectedCampus.name}. Tap to change.`
                      : 'Select your college campus'
                  }>
                  <View
                    style={[
                      styles.collegeIconBox,
                      Boolean(selectedCampus) && styles.collegeIconBoxSelected,
                    ]}>
                    <AppIcon
                      name="school"
                      size={20}
                      color={
                        selectedCampus
                          ? ColorTokens.text.inverse
                          : ColorTokens.brand.primary
                      }
                    />
                  </View>

                  <View style={styles.collegeTextWrap}>
                    <Text
                      style={[
                        styles.collegeTitle,
                        !selectedCampus && styles.collegePlaceholder,
                      ]}
                      numberOfLines={1}>
                      {selectedCampus
                        ? selectedCampus.name
                        : 'Select your college campus'}
                    </Text>
                    <Text style={styles.collegeSubtitle} numberOfLines={1}>
                      {selectedCampus
                        ? `${selectedCampus.shortLabel} • ${selectedCampus.city}, ${selectedCampus.state}`
                        : 'Tap to browse supported Maharashtra campuses'}
                    </Text>
                  </View>

                  <AppIcon
                    name="chevronRight"
                    size={20}
                    color={ColorTokens.text.secondary}
                  />
                </Pressable>
                <FormErrorMessage message={fieldErrors.collegeId} />
              </View>

              <PasswordInput
                label="Password"
                placeholder="At least 8 chars with letter & number"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: '' }));
                  }
                }}
                error={fieldErrors.password}
                showStrength
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="next"
              />

              <PasswordInput
                label="Confirm Password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChangeText={(value) => {
                  setConfirmPassword(value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      confirmPassword: '',
                    }));
                  }
                }}
                error={fieldErrors.confirmPassword}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="done"
              />

              <View style={styles.termsWrap}>
                <View style={styles.termsRow}>
                  <Pressable
                    onPress={() => {
                      const next = !acceptedTerms;
                      setAcceptedTerms(next);
                      if (next && fieldErrors.acceptedTerms) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          acceptedTerms: '',
                        }));
                      }
                    }}
                    style={[
                      styles.checkboxBox,
                      acceptedTerms && styles.checkboxBoxChecked,
                      Boolean(fieldErrors.acceptedTerms) &&
                        !acceptedTerms &&
                        styles.checkboxBoxError,
                    ]}
                    hitSlop={8}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: acceptedTerms }}
                    accessibilityLabel="Accept Terms of Service and Privacy Policy">
                    {acceptedTerms ? (
                      <AppIcon
                        name="checkCircle"
                        size={15}
                        color={ColorTokens.text.inverse}
                      />
                    ) : null}
                  </Pressable>

                  <View style={styles.termsTextWrap}>
                    <Text style={styles.termsText}>
                      I agree to the{' '}
                      <Text
                        style={styles.termsLink}
                        onPress={() => setLegalDoc('terms')}>
                        Terms of Service
                      </Text>{' '}
                      and{' '}
                      <Text
                        style={styles.termsLink}
                        onPress={() => setLegalDoc('privacy')}>
                        Privacy Policy
                      </Text>
                      .
                    </Text>
                  </View>
                </View>
                <FormErrorMessage message={fieldErrors.acceptedTerms} />
              </View>
            </View>

            <PrimaryAuthButton
              title="Create Account"
              onPress={handleSubmit}
              loading={isLoading}
            />

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Already have an account? </Text>
              <Pressable
                onPress={() => {
                  clearFeedback();
                  router.push('/(auth)/login');
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Sign In">
                <Text style={styles.footerLink}>Sign In</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={activeDoc !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setLegalDoc(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <Text style={styles.modalTitle}>{activeDoc?.title}</Text>
                <Text style={styles.modalSubtitle}>{activeDoc?.subtitle}</Text>
              </View>
              <Pressable
                onPress={() => setLegalDoc(null)}
                style={({ pressed }) => [
                  styles.modalCloseBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close legal preview">
                <AppIcon
                  name="close"
                  size={18}
                  color={ColorTokens.brand.textPrimary}
                />
              </Pressable>
            </View>

            <View style={styles.modalBody}>
              {activeDoc?.body.map((paragraph, idx) => (
                <Text key={idx} style={styles.modalParagraph}>
                  {paragraph}
                </Text>
              ))}
            </View>

            <PrimaryAuthButton
              title="Close"
              onPress={() => setLegalDoc(null)}
            />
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
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  formContainer: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 18,
  },
  fieldsCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 18,
    gap: 16,
  },
  collegeFieldWrap: {
    gap: 6,
  },
  fieldLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
    marginLeft: 2,
  },
  collegeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.md,
    borderWidth: 1.2,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  collegeCardSelected: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderColor: ColorTokens.brand.primary,
  },
  collegeCardError: {
    borderColor: '#DC2626',
  },
  collegeIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collegeIconBoxSelected: {
    backgroundColor: ColorTokens.brand.primary,
  },
  collegeTextWrap: {
    flex: 1,
    gap: 2,
  },
  collegeTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  collegePlaceholder: {
    color: ColorTokens.text.secondary,
  },
  collegeSubtitle: {
    color: ColorTokens.text.secondary,
    fontSize: 12,
  },
  termsWrap: {
    gap: 4,
    paddingTop: 2,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: ColorTokens.surface.divider,
    backgroundColor: ColorTokens.surface.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxBoxChecked: {
    borderColor: ColorTokens.brand.primary,
    backgroundColor: ColorTokens.brand.primary,
  },
  checkboxBoxError: {
    borderColor: '#DC2626',
  },
  termsTextWrap: {
    flex: 1,
  },
  termsText: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
    lineHeight: 19,
  },
  termsLink: {
    color: ColorTokens.brand.primary,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 6,
  },
  footerText: {
    color: ColorTokens.text.secondary,
    fontSize: 14,
  },
  footerLink: {
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.84,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(13, 26, 25, 0.56)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    backgroundColor: ColorTokens.brand.background,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 20,
    gap: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitleWrap: {
    flex: 1,
    gap: 2,
  },
  modalTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ColorTokens.surface.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    gap: 10,
  },
  modalParagraph: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 20,
  },
});

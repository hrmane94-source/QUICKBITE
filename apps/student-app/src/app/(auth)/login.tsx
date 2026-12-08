import { router } from 'expo-router';
import { useState } from 'react';
import {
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
  AuthHeader,
  AuthInput,
  FormErrorMessage,
  PasswordInput,
  PrimaryAuthButton,
} from '@/components/auth';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import { useAuth } from '@/state/auth-context';
import { loginFormSchema, validateWithSchema } from '@/utils/auth-validation';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const {
    signIn,
    resendConfirmationEmail,
    isLoading,
    authError,
    authErrorCode,
    authNotice,
    clearFeedback,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberSession, setRememberSession] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleBack = () => {
    clearFeedback();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/welcome');
    }
  };

  const handleSubmit = async () => {
    if (isLoading) return;

    clearFeedback();
    const validation = validateWithSchema(loginFormSchema, {
      email,
      password,
    });

    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    const ok = await signIn({
      email: validation.data.email,
      password: validation.data.password,
      rememberSession,
    });

    if (ok) {
      router.replace('/(tabs)');
    }
  };

  const handleResendConfirmation = async () => {
    if (isLoading) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldErrors({ email: 'Enter your email address to resend verification' });
      return;
    }
    await resendConfirmationEmail(trimmedEmail);
  };

  return (
    <View style={styles.screen}>
      <AuthHeader
        title="Sign In"
        subtitle="Welcome back to QuickBite"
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
            {authNotice ? (
              <View style={styles.noticeCard}>
                <View style={styles.noticeIcon}>
                  <AppIcon
                    name="checkCircle"
                    size={18}
                    color={ColorTokens.brand.primary}
                  />
                </View>
                <View style={styles.noticeTextWrap}>
                  <Text style={styles.noticeTitle}>Account Update</Text>
                  <Text style={styles.noticeDesc}>{authNotice}</Text>
                </View>
              </View>
            ) : null}

            <FormErrorMessage message={authError} variant="banner" />

            {authErrorCode === 'EMAIL_NOT_CONFIRMED' ? (
              <Pressable
                onPress={handleResendConfirmation}
                disabled={isLoading}
                style={({ pressed }) => [
                  styles.resendBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Resend confirmation email">
                <AppIcon
                  name="mail"
                  size={16}
                  color={ColorTokens.brand.primary}
                />
                <Text style={styles.resendBtnText}>
                  Resend Confirmation Email
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.fieldsCard}>
              <AuthInput
                label="College or Personal Email"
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

              <PasswordInput
                label="Password"
                placeholder="Enter your password"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: '' }));
                  }
                }}
                error={fieldErrors.password}
                autoComplete="password"
                textContentType="password"
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
              />

              <View style={styles.optionsRow}>
                <Pressable
                  onPress={() => setRememberSession((prev) => !prev)}
                  style={styles.checkboxRow}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: rememberSession }}
                  accessibilityLabel="Remember session">
                  <View
                    style={[
                      styles.checkboxBox,
                      rememberSession && styles.checkboxBoxChecked,
                    ]}>
                    {rememberSession ? (
                      <AppIcon
                        name="checkCircle"
                        size={15}
                        color={ColorTokens.text.inverse}
                      />
                    ) : null}
                  </View>
                  <Text style={styles.checkboxLabel}>Keep me signed in</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    clearFeedback();
                    router.push('/(auth)/forgot-password');
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Forgot Password">
                  <Text style={styles.forgotLink}>Forgot Password?</Text>
                </Pressable>
              </View>
            </View>

            <PrimaryAuthButton
              title="Sign In"
              onPress={handleSubmit}
              loading={isLoading}
            />

            <View style={styles.footerLinks}>
              <View style={styles.footerRow}>
                <Text style={styles.footerText}>New to QuickBite? </Text>
                <Pressable
                  onPress={() => {
                    clearFeedback();
                    router.push('/(auth)/register');
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Create Account">
                  <Text style={styles.footerLink}>Create Account</Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => {
                  clearFeedback();
                  router.replace('/(auth)/welcome');
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Back to Welcome">
                <Text style={styles.backWelcomeLink}>Back to Welcome</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
    padding: 14,
  },
  noticeIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: ColorTokens.surface.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeTextWrap: {
    flex: 1,
    gap: 3,
  },
  noticeTitle: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 13.5,
    fontWeight: '800',
  },
  noticeDesc: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 12.5,
    lineHeight: 18,
  },
  resendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.primary,
    borderRadius: Radii.md,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  resendBtnText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 13.5,
    fontWeight: '800',
  },
  fieldsCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 18,
    gap: 16,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 2,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  },
  checkboxBoxChecked: {
    borderColor: ColorTokens.brand.primary,
    backgroundColor: ColorTokens.brand.primary,
  },
  checkboxLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  forgotLink: {
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  footerLinks: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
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
  backWelcomeLink: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
});

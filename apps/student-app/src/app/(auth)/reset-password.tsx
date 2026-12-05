import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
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
  FormErrorMessage,
  PasswordInput,
  PrimaryAuthButton,
} from '@/components/auth';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import { useAuth } from '@/state/auth-context';
import {
  resetPasswordFormSchema,
  validateWithSchema,
} from '@/utils/auth-validation';

export default function ResetPasswordScreen() {
  const insets = useSafeAreaInsets();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const {
    completePasswordReset,
    isLoading,
    authError,
    clearFeedback,
  } = useAuth();

  const recoveryToken =
    typeof token === 'string' && token.trim().length > 0
      ? token.trim()
      : undefined;

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      clearFeedback();
    }, [clearFeedback])
  );

  const handleBack = () => {
    clearFeedback();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  const handleSubmit = async () => {
    if (isLoading) return;

    clearFeedback();
    const validation = validateWithSchema(resetPasswordFormSchema, {
      password,
      confirmPassword,
    });

    if (!validation.ok) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    const ok = await completePasswordReset({
      newPassword: validation.data.password,
      recoveryToken,
    });

    if (ok) {
      router.replace('/(auth)/login');
    }
  };

  return (
    <View style={styles.screen}>
      <AuthHeader
        title="Reset Password"
        subtitle="Set a new account password"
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
            {!recoveryToken ? (
              <View style={styles.linkNoticeCard}>
                <View style={styles.linkNoticeIcon}>
                  <AppIcon
                    name="error"
                    size={18}
                    color={ColorTokens.brand.highlightDeep}
                  />
                </View>
                <View style={styles.linkNoticeTextWrap}>
                  <Text style={styles.linkNoticeTitle}>
                    Password Update Coming Soon (S5)
                  </Text>
                  <Text style={styles.linkNoticeDesc}>
                    No active recovery link (
                    <Text style={styles.monoText}>
                      quickbite://reset-password
                    </Text>
                    ) was detected. Password updates connect via Supabase Auth in
                    milestone S5, and no password will be changed here.
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.tokenActiveCard}>
                <AppIcon
                  name="verifiedUser"
                  size={18}
                  color={ColorTokens.brand.primary}
                />
                <Text style={styles.tokenActiveText}>
                  Recovery link detected (S5 preview). Live verification connects
                  with Supabase Auth in milestone S5; no password is updated yet.
                </Text>
              </View>
            )}

            <FormErrorMessage message={authError} variant="banner" />

            <View style={styles.fieldsCard}>
              <PasswordInput
                label="New Password"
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
                label="Confirm New Password"
                placeholder="Re-enter your new password"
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
                onSubmitEditing={handleSubmit}
              />
            </View>

            <View style={styles.actionsGroup}>
              <PrimaryAuthButton
                title="Update Password"
                onPress={handleSubmit}
                loading={isLoading}
              />

              <PrimaryAuthButton
                title="Back to Sign In"
                variant="secondary"
                onPress={() => {
                  clearFeedback();
                  router.replace('/(auth)/login');
                }}
              />

              <Pressable
                onPress={() => {
                  clearFeedback();
                  router.replace('/(auth)/welcome');
                }}
                style={styles.backWelcomeBtn}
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
  linkNoticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FFF4ED',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: '#FED7AA',
    padding: 14,
  },
  linkNoticeIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkNoticeTextWrap: {
    flex: 1,
    gap: 4,
  },
  linkNoticeTitle: {
    color: '#9A3412',
    fontSize: 13.5,
    fontWeight: '800',
  },
  linkNoticeDesc: {
    color: '#7C2D12',
    fontSize: 12.5,
    lineHeight: 18,
  },
  monoText: {
    fontWeight: '700',
  },
  tokenActiveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
    padding: 12,
  },
  tokenActiveText: {
    flex: 1,
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
  fieldsCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 18,
    gap: 16,
  },
  actionsGroup: {
    gap: 12,
  },
  backWelcomeBtn: {
    alignSelf: 'center',
    paddingVertical: 4,
  },
  backWelcomeLink: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    fontWeight: '700',
  },
});

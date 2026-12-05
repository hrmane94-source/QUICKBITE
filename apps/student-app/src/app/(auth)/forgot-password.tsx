import { router, useFocusEffect } from 'expo-router';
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
  AuthInput,
  FormErrorMessage,
  PrimaryAuthButton,
} from '@/components/auth';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import { useAuth } from '@/state/auth-context';
import {
  forgotPasswordFormSchema,
  validateWithSchema,
} from '@/utils/auth-validation';

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const {
    requestPasswordRecovery,
    isLoading,
    authError,
    clearFeedback,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);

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
    const validation = validateWithSchema(forgotPasswordFormSchema, { email });
    if (!validation.ok) {
      setFieldError(validation.fieldErrors.email);
      return;
    }

    setFieldError(undefined);
    await requestPasswordRecovery(validation.data.email);
  };

  return (
    <View style={styles.screen}>
      <AuthHeader
        title="Forgot Password"
        subtitle="Account recovery instructions"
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
            <View style={styles.noticeCard}>
              <View style={styles.noticeIcon}>
                <AppIcon
                  name="shield"
                  size={18}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <View style={styles.noticeTextWrap}>
                <Text style={styles.noticeTitle}>
                  Password Recovery Coming Soon (S5)
                </Text>
                <Text style={styles.noticeDesc}>
                  Enter your email to preview recovery validation. Email delivery
                  connects via Supabase Auth in milestone S5, so no reset email
                  is sent in this prototype.
                </Text>
              </View>
            </View>

            <FormErrorMessage message={authError} variant="banner" />

            <View style={styles.fieldsCard}>
              <AuthInput
                label="Registered Email Address"
                icon="mail"
                placeholder="student@college.edu.in"
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  if (fieldError) setFieldError(undefined);
                }}
                error={fieldError}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
              />
            </View>

            <PrimaryAuthButton
              title="Send Recovery Link"
              onPress={handleSubmit}
              loading={isLoading}
            />

            <View style={styles.linksGroup}>
              <Pressable
                onPress={() => {
                  clearFeedback();
                  router.push('/(auth)/reset-password');
                }}
                style={({ pressed }) => [
                  styles.secondaryLinkBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Preview Reset Password Screen">
                <Text style={styles.secondaryLinkText}>
                  Preview Reset Password Screen
                </Text>
                <AppIcon
                  name="chevronRight"
                  size={16}
                  color={ColorTokens.brand.primary}
                />
              </Pressable>

              <Pressable
                onPress={handleBack}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Back to Sign In">
                <Text style={styles.backLinkText}>Back to Sign In</Text>
              </Pressable>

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
    borderColor: ColorTokens.brand.accent,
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
    gap: 4,
  },
  noticeTitle: {
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  noticeDesc: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  fieldsCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 18,
  },
  linksGroup: {
    alignItems: 'center',
    gap: 14,
    paddingTop: 4,
  },
  secondaryLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
  },
  secondaryLinkText: {
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  backLinkText: {
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '700',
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

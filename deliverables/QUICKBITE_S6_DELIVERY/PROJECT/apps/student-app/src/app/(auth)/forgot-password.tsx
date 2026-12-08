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
    authNotice,
    clearFeedback,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);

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
        subtitle="Send a recovery link to your email"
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
                  <Text style={styles.noticeTitle}>Recovery Email Sent</Text>
                  <Text style={styles.noticeDesc}>{authNotice}</Text>
                </View>
              </View>
            ) : (
              <View style={styles.infoCard}>
                <View style={styles.noticeIcon}>
                  <AppIcon
                    name="mail"
                    size={18}
                    color={ColorTokens.brand.primary}
                  />
                </View>
                <View style={styles.noticeTextWrap}>
                  <Text style={styles.noticeTitle}>Reset via Email Link</Text>
                  <Text style={styles.noticeDesc}>
                    Enter your registered QuickBite email address. We will send
                    you a secure link that opens the password reset screen in
                    this app.
                  </Text>
                </View>
              </View>
            )}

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
    borderColor: ColorTokens.brand.primary,
    padding: 14,
  },
  infoCard: {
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
    gap: 4,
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
});

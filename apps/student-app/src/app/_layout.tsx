import {
  DefaultTheme,
  type Href,
  router,
  Stack,
  ThemeProvider,
  useGlobalSearchParams,
  useRootNavigationState,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { ColorTokens } from '@/constants/theme';
import { registerSupabaseAuthAutoRefresh } from '@/lib/supabase';
import { AuthProvider, useAuth } from '@/state/auth-context';
import { CartProvider } from '@/state/cart-context';
import { NotificationProvider } from '@/state/notification-context';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const QuickBiteLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: ColorTokens.brand.background,
    card: ColorTokens.surface.cardLight,
    text: ColorTokens.brand.textPrimary,
    border: ColorTokens.surface.divider,
    primary: ColorTokens.brand.primary,
  },
};

function RootNavigator() {
  const { isAuthenticated, status } = useAuth();
  const rootNavigationState = useRootNavigationState();
  const segments = useSegments();
  const globalParams = useGlobalSearchParams<{ next?: string }>();

  const hasBootHandledRef = useRef(false);
  const hasHiddenSplashRef = useRef(false);
  const wasAuthenticatedRef = useRef(false);

  useEffect(() => {
    if (!rootNavigationState?.key || status === 'restoring') return;

    const inAuthGroup = segments[0] === '(auth)';
    const authChild = inAuthGroup ? segments[1] : undefined;
    const isResetPasswordRoute = authChild === 'reset-password';
    const isSwitchCollegeFromHome =
      authChild === 'select-college' && globalParams.next === 'home';

    if (!hasBootHandledRef.current) {
      hasBootHandledRef.current = true;
      wasAuthenticatedRef.current = isAuthenticated;

      if (!isAuthenticated && !inAuthGroup) {
        router.replace('/(auth)/welcome' as Href);
      } else if (
        isAuthenticated &&
        inAuthGroup &&
        !isResetPasswordRoute &&
        !isSwitchCollegeFromHome
      ) {
        router.replace('/(tabs)' as Href);
      }
    } else {
      const justLoggedOut = wasAuthenticatedRef.current && !isAuthenticated;
      wasAuthenticatedRef.current = isAuthenticated;

      if (justLoggedOut) {
        if (!inAuthGroup || authChild === 'select-college') {
          router.replace('/(auth)/welcome' as Href);
        }
      } else if (
        isAuthenticated &&
        inAuthGroup &&
        !isResetPasswordRoute &&
        !isSwitchCollegeFromHome
      ) {
        router.replace('/(tabs)' as Href);
      }
    }

    if (!hasHiddenSplashRef.current) {
      hasHiddenSplashRef.current = true;
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [
    globalParams.next,
    isAuthenticated,
    rootNavigationState?.key,
    segments,
    status,
  ]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="canteen/[id]" />
        <Stack.Screen name="cart" />
        <Stack.Screen name="checkout" />
        <Stack.Screen name="order-confirmation" />
        <Stack.Screen name="order-tracking" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="notification-preferences" />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="account-settings" />
        <Stack.Screen name="help" />
        <Stack.Screen name="legal/terms" />
        <Stack.Screen name="legal/privacy" />
      </Stack>
      {status !== 'restoring' ? <AnimatedSplashOverlay /> : null}
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    registerSupabaseAuthAutoRefresh();
  }, []);

  return (
    <AuthProvider>
      <CartProvider>
        <NotificationProvider>
          <ThemeProvider value={QuickBiteLightTheme}>
            <StatusBar style="light" />
            <RootNavigator />
          </ThemeProvider>
        </NotificationProvider>
      </CartProvider>
    </AuthProvider>
  );
}

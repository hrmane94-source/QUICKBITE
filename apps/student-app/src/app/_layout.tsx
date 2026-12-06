import {
  DefaultTheme,
  type Href,
  router,
  Stack,
  ThemeProvider,
  useRootNavigationState,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { ColorTokens } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/state/auth-context';
import { CartProvider } from '@/state/cart-context';
import { NotificationProvider } from '@/state/notification-context';

SplashScreen.preventAutoHideAsync();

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
  const hasBootRedirectedRef = useRef(false);

  useEffect(() => {
    if (!rootNavigationState?.key || status === 'restoring') return;
    if (hasBootRedirectedRef.current) return;

    hasBootRedirectedRef.current = true;
    const inAuthGroup = segments[0] === '(auth)';
    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/welcome' as Href);
    }
  }, [isAuthenticated, rootNavigationState?.key, segments, status]);

  return (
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
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <CartProvider>
        <NotificationProvider>
          <ThemeProvider value={QuickBiteLightTheme}>
            <StatusBar style="light" />
            <AnimatedSplashOverlay />
            <RootNavigator />
          </ThemeProvider>
        </NotificationProvider>
      </CartProvider>
    </AuthProvider>
  );
}

import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { ColorTokens } from '@/constants/theme';
import { CartProvider } from '@/state/cart-context';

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

export default function RootLayout() {
  return (
    <CartProvider>
      <ThemeProvider value={QuickBiteLightTheme}>
        <StatusBar style="light" />
        <AnimatedSplashOverlay />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="canteen/[id]" />
          <Stack.Screen name="cart" />
          <Stack.Screen name="checkout" />
          <Stack.Screen name="order-confirmation" />
          <Stack.Screen name="order-tracking" />
        </Stack>
      </ThemeProvider>
    </CartProvider>
  );
}

/**
 * QuickBite Design System Tokens ("Premium Hybrid")
 * Reference: docs/DESIGN_SYSTEM.md
 */

import '@/global.css';

import { Platform } from 'react-native';

export const ColorTokens = {
  brand: {
    primary: '#073B3A',      // Deep Teal
    primaryDark: '#052A29',  // Deeper Teal for subtle depth
    accent: '#B9F5D0',       // Fresh Mint
    accentSoft: '#DDF7E7',   // Soft Mint pill surface
    background: '#FAF9F4',   // Soft Ivory
    highlight: '#FF735C',    // Coral
    highlightDeep: '#C92A2A',// Deep Coral/Red underline & active indicator
    textPrimary: '#202726',  // Charcoal
  },
  surface: {
    cardLight: '#FFFFFF',
    cardElevated: '#F4F2EB',
    cardDark: '#0D1A19',
    divider: '#E4E2DC',
  },
  text: {
    primary: '#202726',
    secondary: '#5C6664',
    muted: '#7A8583',
    inverse: '#FAF9F4',
  },
  feedback: {
    success: '#10B981',
    warning: '#F59E0B',
    error: '#EF4444',
    info: '#3B82F6',
  },
} as const;

export const Colors = {
  light: {
    text: ColorTokens.brand.textPrimary,
    background: ColorTokens.brand.background,
    backgroundElement: ColorTokens.surface.cardElevated,
    backgroundSelected: ColorTokens.brand.accentSoft,
    textSecondary: ColorTokens.text.secondary,
  },
  dark: {
    text: ColorTokens.brand.textPrimary,
    background: ColorTokens.brand.background,
    backgroundElement: ColorTokens.surface.cardElevated,
    backgroundSelected: ColorTokens.brand.accentSoft,
    textSecondary: ColorTokens.text.secondary,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radii = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

export const BottomTabInset = Platform.select({ ios: 74, android: 78 }) ?? 76;
export const MaxContentWidth = 600;

/**
 * QuickBite Design System Tokens ("Premium Hybrid")
 * Reference: docs/DESIGN_SYSTEM.md
 */

import '@/global.css';

import { Platform } from 'react-native';

export const ColorTokens = {
  brand: {
    primary: '#D92B24',      // Flame Red
    primaryDark: '#A61E1E',  // Deep Red for subtle depth
    accent: '#FFE8E6',       // Soft Blush
    accentSoft: '#FFE8E6',   // Soft Blush pill surface
    accentBorder: '#FFC7C2', // Soft Blush border
    background: '#FAF9F4',   // Warm Ivory
    highlight: '#FF5A4E',    // Flame Highlight
    highlightDeep: '#A61E1E',// Deep Red underline & active indicator
    textPrimary: '#1E1B1A',  // Charcoal
  },
  surface: {
    cardLight: '#FFFFFF',
    cardElevated: '#F4F1EC',
    cardDark: '#1E1B1A',
    divider: '#E6E1DC',
  },
  text: {
    primary: '#1E1B1A',
    secondary: '#5E5755',
    muted: '#7B7270',
    inverse: '#FAF9F4',
  },
  feedback: {
    success: '#15803D',
    warning: '#B45309',
    error: '#B91C1C',
    info: '#1D4ED8',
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

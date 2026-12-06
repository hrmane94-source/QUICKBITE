import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Radii } from '@/constants/theme';

interface AuthHeaderProps {
  title: string;
  subtitle: string;
  badgeText?: string;
  onBackPress?: () => void;
}

export function AuthHeader({
  title,
  subtitle,
  badgeText = 'Student Account',
  onBackPress,
}: AuthHeaderProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
      <View style={styles.decorCircle} pointerEvents="none" />

      <View style={styles.topRow}>
        <Pressable
          onPress={onBackPress ?? (() => router.back())}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <AppIcon name="back" size={20} color="#FAF9F4" />
        </Pressable>

        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badgeText}</Text>
        </View>
      </View>

      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    overflow: 'hidden',
    position: 'relative',
  },
  decorCircle: {
    position: 'absolute',
    right: -36,
    top: -24,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(185, 245, 208, 0.08)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    backgroundColor: 'rgba(185, 245, 208, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(185, 245, 208, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  badgeText: {
    color: ColorTokens.brand.accent,
    fontSize: 11,
    fontWeight: '700',
  },
  title: {
    color: '#FAF9F4',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: ColorTokens.brand.accent,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    marginTop: 4,
  },
  pressed: {
    opacity: 0.82,
  },
});

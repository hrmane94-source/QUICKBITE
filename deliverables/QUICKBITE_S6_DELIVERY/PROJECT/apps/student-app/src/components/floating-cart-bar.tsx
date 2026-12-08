import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Radii } from '@/constants/theme';
import { formatRupeesFromPaise } from '@/data/sample-catalog';
import { useCart } from '@/state/cart-context';

interface FloatingCartBarProps {
  bottomOffset?: number;
}

export function FloatingCartBar({ bottomOffset = 16 }: FloatingCartBarProps) {
  const { totalItems, subtotalPaise, cartCanteen, isLiveCatalog } = useCart();

  if (totalItems <= 0) {
    return null;
  }

  return (
    <View style={[styles.wrapper, { bottom: bottomOffset }]} pointerEvents="box-none">
      <Pressable
        onPress={() => router.push('/cart')}
        style={({ pressed }) => [styles.bar, pressed && styles.barPressed]}
        accessibilityRole="button"
        accessibilityLabel={`View cart with ${totalItems} items, subtotal ${formatRupeesFromPaise(subtotalPaise)}`}>
        <View style={styles.leftGroup}>
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{totalItems}</Text>
          </View>
          <View>
            <Text style={styles.canteenText} numberOfLines={1}>
              {cartCanteen?.name ?? 'Your order'}
            </Text>
            <Text style={styles.metaText}>
              {formatRupeesFromPaise(subtotalPaise)} • {isLiveCatalog ? 'Cart' : 'Sample cart'}
            </Text>
          </View>
        </View>

        <View style={styles.rightGroup}>
          <Text style={styles.ctaText}>View order</Text>
          <AppIcon name="chevronRight" size={18} color={ColorTokens.text.inverse} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 20,
  },
  bar: {
    backgroundColor: ColorTokens.brand.primary,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#1E1B1A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
  },
  barPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  countBadge: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: ColorTokens.brand.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  countText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 13,
    fontWeight: '800',
  },
  canteenText: {
    color: '#FAF9F4',
    fontSize: 14,
    fontWeight: '700',
  },
  metaText: {
    color: 'rgba(250, 249, 244, 0.9)',
    fontSize: 12,
    fontWeight: '500',
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 8,
  },
  ctaText: {
    color: '#FAF9F4',
    fontSize: 14,
    fontWeight: '700',
  },
});

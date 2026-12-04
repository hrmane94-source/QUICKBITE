import { ORDER_STATUS_META } from '@quickbite/shared';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Fonts, Radii } from '@/constants/theme';
import { formatRupeesFromPaise } from '@/data/sample-catalog';
import { useCart } from '@/state/cart-context';

export default function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const { totalItems, totalPaise, cartCanteen, orders } = useCart();

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 20) }]}>
        <Text style={styles.headerTitle}>Orders</Text>
        <Text style={styles.headerSub}>
          Digital pickup tokens & session order history
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        {totalItems > 0 && (
          <Pressable
            onPress={() => router.push('/cart')}
            style={({ pressed }) => [styles.activeCartCard, pressed && styles.pressed]}>
            <View style={styles.cardLeft}>
              <View style={styles.iconBox}>
                <AppIcon name="bag" size={20} color={ColorTokens.brand.primary} />
              </View>
              <View>
                <Text style={styles.cardTitle}>
                  In-memory cart ({totalItems} {totalItems === 1 ? 'item' : 'items'})
                </Text>
                <Text style={styles.cardSub}>
                  {cartCanteen?.name ?? 'Canteen'} • {formatRupeesFromPaise(totalPaise)}
                </Text>
              </View>
            </View>
            <AppIcon name="chevronRight" size={20} color={ColorTokens.brand.primary} />
          </Pressable>
        )}

        {orders.length > 0 ? (
          <View style={styles.ordersList}>
            {orders.map((order) => (
              <Pressable
                key={order.id}
                onPress={() =>
                  router.push({
                    pathname: '/order-tracking',
                    params: { orderId: order.id },
                  })
                }
                style={({ pressed }) => [styles.orderCard, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Track order ${order.id}, pickup token ${order.pickupToken}`}>
                <View style={styles.orderTopRow}>
                  <View style={styles.tokenBadge}>
                    <Text style={styles.tokenBadgeLabel}>TOKEN</Text>
                    <Text style={styles.tokenBadgeValue}>{order.pickupToken}</Text>
                  </View>

                  <View
                    style={[
                      styles.statusPill,
                      order.status === 'READY_FOR_PICKUP' && styles.statusPillReady,
                    ]}>
                    <Text
                      style={[
                        styles.statusPillText,
                        order.status === 'READY_FOR_PICKUP' &&
                          styles.statusPillTextReady,
                      ]}>
                      {ORDER_STATUS_META[order.status].label}
                    </Text>
                  </View>
                </View>

                <View style={styles.orderMiddle}>
                  <Text style={styles.orderCanteen}>{order.canteenName}</Text>
                  <Text style={styles.orderItemsSummary} numberOfLines={2}>
                    {order.items
                      .map((entry) => `${entry.quantity} × ${entry.name}`)
                      .join(', ')}
                  </Text>
                </View>

                <View style={styles.orderDivider} />

                <View style={styles.orderBottomRow}>
                  <View>
                    <Text style={styles.orderIdText}>{order.id}</Text>
                    <Text style={styles.orderMetaText}>
                      {order.createdAtLabel} • {order.paymentLabel}
                    </Text>
                  </View>

                  <View style={styles.amountGroup}>
                    <Text style={styles.orderAmount}>
                      {formatRupeesFromPaise(order.totalPaise)}
                    </Text>
                  </View>
                </View>

                <View style={styles.trackLinkRow}>
                  <Text style={styles.trackLinkText}>Track order</Text>
                  <AppIcon name="chevronRight" size={18} color={ColorTokens.brand.primary} />
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.placeholderCard}>
            <View style={styles.placeholderIcon}>
              <AppIcon name="orders" size={28} color={ColorTokens.brand.primary} />
            </View>
            <Text style={styles.placeholderTitle}>No placed orders yet</Text>
            <Text style={styles.placeholderDesc}>
              Orders placed during this session will appear here with their digital pickup token and status.
            </Text>
            <Pressable
              onPress={() => router.push('/')}
              style={({ pressed }) => [styles.browseBtn, pressed && styles.pressed]}>
              <Text style={styles.browseBtnText}>Browse campus canteens</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
  },
  header: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTitle: {
    color: '#FAF9F4',
    fontSize: 28,
    fontWeight: '800',
  },
  headerSub: {
    color: ColorTokens.brand.accent,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    gap: 14,
    paddingBottom: 28,
  },
  activeCartCard: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  cardSub: {
    color: ColorTokens.brand.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  ordersList: {
    gap: 12,
  },
  orderCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 10,
  },
  orderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tokenBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ColorTokens.brand.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
  },
  tokenBadgeLabel: {
    color: ColorTokens.brand.primary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  tokenBadgeValue: {
    color: ColorTokens.brand.primary,
    fontSize: 16,
    fontWeight: '800',
    fontFamily: Fonts.mono,
  },
  statusPill: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusPillReady: {
    backgroundColor: ColorTokens.brand.accent,
  },
  statusPillText: {
    color: ColorTokens.brand.accent,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  statusPillTextReady: {
    color: ColorTokens.brand.primary,
  },
  orderMiddle: {
    gap: 3,
  },
  orderCanteen: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  orderItemsSummary: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 19,
  },
  orderDivider: {
    height: 1,
    backgroundColor: ColorTokens.surface.divider,
  },
  orderBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orderIdText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    fontFamily: Fonts.mono,
  },
  orderMetaText: {
    color: ColorTokens.text.muted,
    fontSize: 12,
    marginTop: 1,
  },
  amountGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  orderAmount: {
    color: ColorTokens.brand.primary,
    fontSize: 17,
    fontWeight: '800',
  },
  trackLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    paddingTop: 2,
  },
  trackLinkText: {
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  placeholderCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  placeholderIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  placeholderTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  placeholderDesc: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  browseBtn: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: Radii.md,
  },
  browseBtnText: {
    color: '#FAF9F4',
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});

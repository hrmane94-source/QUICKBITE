import {
  formatPaiseToInr,
  isTerminalOrderStatus,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  type CanonicalOrderStatus,
} from '@quickbite/shared';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Fonts, Radii } from '@/constants/theme';
import { useAuth } from '@/state/auth-context';
import { type PlacedOrder, useCart } from '@/state/cart-context';

interface StatusPillStyle {
  readonly bg: string;
  readonly text: string;
  readonly border: string;
}

const STATUS_PILL_STYLES: Record<CanonicalOrderStatus, StatusPillStyle> = {
  PAYMENT_PENDING: {
    bg: '#FEF3C7',
    text: '#92400E',
    border: '#FCD34D',
  },
  PLACED: {
    bg: '#FFE8E6',
    text: '#A61E1E',
    border: '#FFC7C2',
  },
  ACCEPTED: {
    bg: '#E0F2FE',
    text: '#075985',
    border: '#7DD3FC',
  },
  PREPARING: {
    bg: '#FEF3C7',
    text: '#92400E',
    border: '#FCD34D',
  },
  READY_FOR_PICKUP: {
    bg: ColorTokens.brand.primary,
    text: '#FAF9F4',
    border: ColorTokens.brand.primaryDark,
  },
  COMPLETED: {
    bg: '#D1FAE5',
    text: '#065F46',
    border: '#6EE7B7',
  },
  CANCELLED: {
    bg: '#FEE2E2',
    text: '#991B1B',
    border: '#FCA5A5',
  },
  REJECTED: {
    bg: '#FECACA',
    text: '#7F1D1D',
    border: '#F87171',
  },
};

function OrderCard({ order }: { order: PlacedOrder }) {
  const statusMeta = ORDER_STATUS_META[order.status];
  const pillStyle = STATUS_PILL_STYLES[order.status];
  const isClosedNegative =
    order.status === 'CANCELLED' || order.status === 'REJECTED';
  const reasonText =
    order.status === 'CANCELLED'
      ? order.cancellationReason
      : order.status === 'REJECTED'
        ? order.rejectionReason
        : undefined;

  const paymentShortLabel =
    PAYMENT_STATUS_META[order.paymentStatus]?.shortLabel ??
    (order.paymentMethod === 'CASHFREE'
      ? 'Cashfree Online'
      : order.paymentMethod === 'RAZORPAY'
        ? 'Razorpay Online'
        : 'Pay at Counter');

  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: '/order-tracking',
          params: { orderId: order.id },
        })
      }
      style={({ pressed }) => [
        styles.orderCard,
        isClosedNegative && styles.orderCardClosed,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Track order ${order.orderNumber}, status ${statusMeta.label}, pickup token ${order.pickupToken}`}>
      <View style={styles.orderTopRow}>
        <View
          style={[
            styles.tokenBadge,
            isClosedNegative && styles.tokenBadgeClosed,
          ]}>
          <Text
            style={[
              styles.tokenBadgeLabel,
              isClosedNegative && styles.tokenBadgeLabelClosed,
            ]}>
            TOKEN
          </Text>
          <Text
            style={[
              styles.tokenBadgeValue,
              isClosedNegative && styles.tokenBadgeValueClosed,
            ]}>
            {order.pickupToken}
          </Text>
        </View>

        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: pillStyle.bg,
              borderColor: pillStyle.border,
            },
          ]}>
          <Text style={[styles.statusPillText, { color: pillStyle.text }]}>
            {statusMeta.label}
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
        {reasonText ? (
          <Text style={styles.reasonHint} numberOfLines={1}>
            {reasonText}
          </Text>
        ) : null}
      </View>

      <View style={styles.orderDivider} />

      <View style={styles.orderBottomRow}>
        <View>
          <Text style={styles.orderIdText}>{order.orderNumber}</Text>
          <Text style={styles.orderMetaText}>
            {order.createdAtLabel} • {paymentShortLabel}
          </Text>
        </View>

        <View style={styles.amountGroup}>
          <Text style={styles.orderAmount}>
            {formatPaiseToInr(order.totalPaise)}
          </Text>
        </View>
      </View>

      <View style={styles.trackLinkRow}>
        <Text style={styles.trackLinkText}>
          {isTerminalOrderStatus(order.status) ? 'View details' : 'Track order'}
        </Text>
        <AppIcon name="chevronRight" size={18} color={ColorTokens.brand.primary} />
      </View>
    </Pressable>
  );
}

export default function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();
  const {
    totalItems,
    totalPaise,
    cartCanteen,
    orders,
    isOrdersLoading,
    ordersError,
    refreshOrders,
  } = useCart();

  const activeOrders = orders.filter(
    (order) => !isTerminalOrderStatus(order.status)
  );
  const pastOrders = orders.filter((order) =>
    isTerminalOrderStatus(order.status)
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 20) }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>Orders</Text>
            <Text style={styles.headerSub}>
              {isAuthenticated
                ? 'Live digital pickup tokens & order history'
                : 'Digital pickup tokens & local session orders'}
            </Text>
          </View>
          {isAuthenticated ? (
            <Pressable
              onPress={() => void refreshOrders()}
              disabled={isOrdersLoading}
              style={({ pressed }) => [
                styles.headerRefreshBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Refresh orders">
              {isOrdersLoading ? (
                <ActivityIndicator size="small" color="#FAF9F4" />
              ) : (
                <Text style={styles.headerRefreshText}>Refresh</Text>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          isAuthenticated ? (
            <RefreshControl
              refreshing={isOrdersLoading}
              onRefresh={() => void refreshOrders()}
              tintColor={ColorTokens.brand.primary}
            />
          ) : undefined
        }
        showsVerticalScrollIndicator={false}>
        {ordersError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <AppIcon name="error" size={17} color="#991B1B" />
            <Text style={styles.errorBannerText}>{ordersError}</Text>
            <Pressable
              onPress={() => void refreshOrders()}
              style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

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
                  Active cart ({totalItems} {totalItems === 1 ? 'item' : 'items'})
                </Text>
                <Text style={styles.cardSub}>
                  {cartCanteen?.name ?? 'Canteen'} • {formatPaiseToInr(totalPaise)}
                </Text>
              </View>
            </View>
            <AppIcon name="chevronRight" size={20} color={ColorTokens.brand.primary} />
          </Pressable>
        )}

        {isOrdersLoading && orders.length === 0 ? (
          <View style={styles.placeholderCard}>
            <ActivityIndicator size="small" color={ColorTokens.brand.primary} />
            <Text style={styles.placeholderTitle}>Loading your orders...</Text>
            <Text style={styles.placeholderDesc}>
              Fetching your active tokens and recent campus orders.
            </Text>
          </View>
        ) : orders.length > 0 ? (
          <View style={styles.sectionsStack}>
            {/* Active Orders */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeadingRow}>
                <Text style={styles.sectionHeading}>Active Orders</Text>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{activeOrders.length}</Text>
                </View>
              </View>

              {activeOrders.length > 0 ? (
                <View style={styles.ordersList}>
                  {activeOrders.map((order) => (
                    <OrderCard key={order.id} order={order} />
                  ))}
                </View>
              ) : (
                <View style={styles.emptySectionCard}>
                  <Text style={styles.emptySectionText}>
                    No active orders right now.
                  </Text>
                </View>
              )}
            </View>

            {/* Past & Closed Orders */}
            {pastOrders.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeadingRow}>
                  <Text style={styles.sectionHeading}>Past & Closed Orders</Text>
                  <View style={styles.countBadgeMuted}>
                    <Text style={styles.countBadgeMutedText}>
                      {pastOrders.length}
                    </Text>
                  </View>
                </View>

                <View style={styles.ordersList}>
                  {pastOrders.map((order) => (
                    <OrderCard key={order.id} order={order} />
                  ))}
                </View>
              </View>
            )}

            <Text style={styles.sessionFooterNote}>
              {isAuthenticated
                ? 'Live status updates automatically via Supabase Realtime.'
                : 'Developer preview mode — offline orders are stored for this session only.'}
            </Text>
          </View>
        ) : (
          <View style={styles.placeholderCard}>
            <View style={styles.placeholderIcon}>
              <AppIcon name="orders" size={28} color={ColorTokens.brand.primary} />
            </View>
            <Text style={styles.placeholderTitle}>No placed orders yet</Text>
            <Text style={styles.placeholderDesc}>
              {isAuthenticated
                ? 'Orders you place at campus canteens will appear here with their live pickup token.'
                : 'Orders placed during this session will appear here with their pickup token.'}
            </Text>
            <Pressable
              onPress={() => router.push('/')}
              style={({ pressed }) => [styles.browseBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Browse campus canteens">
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerRefreshBtn: {
    backgroundColor: 'rgba(166, 30, 30, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 230, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  headerRefreshText: {
    color: '#FAF9F4',
    fontSize: 12,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: Radii.md,
    padding: 12,
  },
  errorBannerText: {
    flex: 1,
    color: '#991B1B',
    fontSize: 12.5,
    fontWeight: '700',
  },
  retryBtn: {
    backgroundColor: '#991B1B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  headerTitle: {
    color: '#FAF9F4',
    fontSize: 28,
    fontWeight: '800',
  },
  headerSub: {
    color: 'rgba(250, 249, 244, 0.92)',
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
  sectionsStack: {
    gap: 18,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeading: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '800',
  },
  countBadge: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  countBadgeText: {
    color: '#FAF9F4',
    fontSize: 11.5,
    fontWeight: '800',
  },
  countBadgeMuted: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  countBadgeMutedText: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptySectionCard: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 14,
    alignItems: 'center',
  },
  emptySectionText: {
    color: ColorTokens.text.secondary,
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
  orderCardClosed: {
    borderColor: '#FECACA',
    backgroundColor: '#FFFCFC',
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
  tokenBadgeClosed: {
    backgroundColor: '#FEE2E2',
  },
  tokenBadgeLabel: {
    color: ColorTokens.brand.primary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  tokenBadgeLabelClosed: {
    color: '#991B1B',
  },
  tokenBadgeValue: {
    color: ColorTokens.brand.primary,
    fontSize: 16,
    fontWeight: '800',
    fontFamily: Fonts.mono,
  },
  tokenBadgeValueClosed: {
    color: '#7F1D1D',
  },
  statusPill: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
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
  reasonHint: {
    color: '#991B1B',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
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
  sessionFooterNote: {
    color: ColorTokens.text.muted,
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 16,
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

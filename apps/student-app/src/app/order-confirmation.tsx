import {
  formatPaiseToInr,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '@quickbite/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Fonts, Radii } from '@/constants/theme';
import { startCashfreeNativeCheckout } from '@/services/cashfree-service';
import { useCart } from '@/state/cart-context';

export default function OrderConfirmationScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const insets = useSafeAreaInsets();
  const {
    getOrderById,
    orders,
    startCashfreeCheckout,
    verifyCashfreePayment,
    syncPaymentStatus,
  } = useCart();
  const [isChecking, setIsChecking] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const order = orderId ? getOrderById(orderId) : orders[0];

  if (!order) {
    return (
      <View
        style={[
          styles.screen,
          styles.emptyWrap,
          { paddingTop: Math.max(insets.top + 16, 28) },
        ]}>
        <AppIcon name="receipt" size={34} color={ColorTokens.brand.primary} />
        <Text style={styles.emptyTitle}>Order not found</Text>
        <Text style={styles.emptySub}>
          We could not find this order in your active history.
        </Text>
        <Pressable
          onPress={() => router.replace('/(tabs)')}
          style={({ pressed }) => [styles.primaryBtn, styles.emptyBtn, pressed && styles.pressed]}>
          <Text style={styles.primaryBtnText}>Back to Home</Text>
        </Pressable>
      </View>
    );
  }

  const statusMeta = ORDER_STATUS_META[order.status];
  const isOnlineOrder =
    order.paymentMethod === 'CASHFREE' || order.paymentMethod === 'RAZORPAY';
  const isUnpaidPending =
    order.status === 'PAYMENT_PENDING' ||
    (isOnlineOrder && order.paymentStatus !== 'CAPTURED' && order.paymentStatus !== 'REFUNDED');
  const isPaid =
    order.paymentStatus === 'CAPTURED' ||
    order.paymentStatus === 'COLLECTED_AT_COUNTER';
  const paymentBadgeLabel =
    PAYMENT_STATUS_META[order.paymentStatus]?.shortLabel ??
    (isOnlineOrder ? 'Pending' : 'Pay at Counter');

  const handleRetryPayment = async () => {
    if (isChecking) return;
    setIsChecking(true);
    setStatusError(null);
    try {
      const created = await startCashfreeCheckout({
        retryOrderId: order.id,
        forceNewAttempt: order.paymentStatus === 'FAILED',
      });
      if (!created.ok) {
        setStatusError(created.message);
        return;
      }
      if (created.alreadyCaptured) {
        await syncPaymentStatus(order.id);
        return;
      }
      const { promise } = startCashfreeNativeCheckout({
        cfOrderId: created.cf_order_id,
        paymentSessionId: created.payment_session_id,
        environment: created.environment,
      });
      const checkout = await promise;
      if (!checkout.ok) {
        await syncPaymentStatus(order.id);
        setStatusError(checkout.message);
        return;
      }
      const verified = await verifyCashfreePayment({
        orderId: order.id,
        cfOrderId: checkout.cfOrderId || created.cf_order_id,
      });
      if (!verified.ok) {
        setStatusError(verified.message);
      }
    } finally {
      setIsChecking(false);
    }
  };

  const handleVerifyStatus = async () => {
    if (isChecking) return;
    setIsChecking(true);
    setStatusError(null);
    try {
      const res = await syncPaymentStatus(order.id);
      if (!res.ok) {
        setStatusError(res.message);
      }
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <View style={styles.screen}>
      {/* Flame-Red Confirmation Header (or Warning Header if Payment Unverified) */}
      <View
        style={[
          styles.header,
          isUnpaidPending && styles.headerPending,
          { paddingTop: Math.max(insets.top + 14, 24) },
        ]}>
        <View style={styles.successIconWrap}>
          <AppIcon
            name={isUnpaidPending ? 'clock' : 'checkCircle'}
            size={34}
            color="#FAF9F4"
          />
        </View>
        <Text style={styles.headerTitle}>
          {isUnpaidPending
            ? order.paymentStatus === 'FAILED'
              ? 'Payment Failed'
              : 'Awaiting Payment'
            : statusMeta.label}
        </Text>
        <Text style={styles.headerSub}>
          {isUnpaidPending
            ? 'Your order will only be sent to the canteen kitchen once Cashfree online payment is verified and captured.'
            : order.isLiveOrder
              ? 'Payment verified! Your order is in the canteen queue. Show your pickup token at the counter when ready.'
              : 'Dev preview order recorded locally for this session.'}
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {statusError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <AppIcon name="error" size={16} color="#991B1B" />
            <Text style={styles.errorBannerText}>{statusError}</Text>
          </View>
        ) : null}

        {isUnpaidPending ? (
          <View style={styles.pendingRecoveryCard}>
            <Text style={styles.pendingRecoveryTitle}>
              Complete or Verify Your Online Payment
            </Text>
            <Text style={styles.pendingRecoveryDesc}>
              Order {order.orderNumber} is not yet in the kitchen queue. Tap Retry Payment to finish checkout, or Refresh Status if you already completed UPI/card payment.
            </Text>
            <View style={styles.pendingActionsRow}>
              <Pressable
                onPress={() => void handleRetryPayment()}
                disabled={isChecking}
                style={({ pressed }) => [
                  styles.trackBtn,
                  pressed && styles.pressed,
                ]}>
                {isChecking ? (
                  <ActivityIndicator size="small" color="#FAF9F4" />
                ) : (
                  <Text style={styles.trackBtnText}>Retry Payment</Text>
                )}
              </Pressable>
              <Pressable
                onPress={() => void handleVerifyStatus()}
                disabled={isChecking}
                style={({ pressed }) => [
                  styles.secondaryMiniBtn,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.secondaryMiniBtnText}>Check Status</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          /* Prominent Digital Pickup Token Card (Verified Paid Only) */
          <View style={styles.tokenCard}>
            <View style={styles.tokenTopRow}>
              <Text style={styles.tokenLabel}>DIGITAL PICKUP TOKEN</Text>
              <View style={styles.statusBadge}>
                <Text style={styles.statusBadgeText}>{statusMeta.label}</Text>
              </View>
            </View>

            <Text style={styles.tokenValue}>{order.pickupToken}</Text>

            <View style={styles.tokenMetaRow}>
              <View style={styles.prepPill}>
                <AppIcon name="clock" size={14} color={ColorTokens.brand.primaryDark} />
                <Text style={styles.prepPillText}>
                  Est. ~{order.estimatedPickupMinutes} min
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/order-tracking',
                  params: { orderId: order.id },
                })
              }
              style={({ pressed }) => [styles.trackBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Track Order">
              <Text style={styles.trackBtnText}>Track Order</Text>
              <AppIcon name="chevronRight" size={16} color="#FAF9F4" />
            </Pressable>
          </View>
        )}

        {/* Order Metadata & Payment Info */}
        <View style={styles.detailsCard}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Order Number</Text>
            <Text style={styles.detailMono}>{order.orderNumber}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Status</Text>
            <Text style={styles.detailValue}>{statusMeta.label}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Canteen</Text>
            <Text style={styles.detailValue}>{order.canteenName}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Location</Text>
            <Text style={styles.detailValueSecondary} numberOfLines={1}>
              {order.campusLabel} • {order.canteenLocation}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Payment</Text>
            <View
              style={[
                styles.paymentBadge,
                isPaid && styles.paymentBadgePaid,
                (order.paymentStatus === 'CANCELLED' ||
                  order.paymentStatus === 'FAILED') &&
                  styles.paymentBadgeCancelled,
              ]}>
              <Text
                style={[
                  styles.paymentBadgeText,
                  isPaid && styles.paymentBadgeTextPaid,
                  (order.paymentStatus === 'CANCELLED' ||
                    order.paymentStatus === 'FAILED') &&
                    styles.paymentBadgeTextCancelled,
                ]}>
                {paymentBadgeLabel}
              </Text>
            </View>
          </View>
          {order.activeCfPaymentId ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Cashfree Ref</Text>
              <Text style={styles.detailMono}>{order.activeCfPaymentId}</Text>
            </View>
          ) : order.activeCfOrderId ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Cashfree Order</Text>
              <Text style={styles.detailMono}>{order.activeCfOrderId}</Text>
            </View>
          ) : order.activeRazorpayPaymentId ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Razorpay Ref</Text>
              <Text style={styles.detailMono}>{order.activeRazorpayPaymentId}</Text>
            </View>
          ) : null}
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Placed at</Text>
            <Text style={styles.detailValue}>{order.createdAtLabel}</Text>
          </View>
        </View>

        {/* Ordered Items Summary */}
        <View style={styles.detailsCard}>
          <Text style={styles.itemsHeading}>
            Order Items ({order.totalItems})
          </Text>

          {order.items.map((item, idx) => (
            <View
              key={item.menuItemId}
              style={[
                styles.itemRow,
                idx < order.items.length - 1 && styles.itemRowDivider,
              ]}>
              <Text style={styles.itemName}>
                {item.quantity} × {item.name}
              </Text>
              <Text style={styles.itemTotal}>
                {formatPaiseToInr(item.lineTotalPaise)}
              </Text>
            </View>
          ))}

          <View style={styles.amountDivider} />

          <View style={styles.itemRow}>
            <Text style={styles.amountTotalLabel}>Order amount</Text>
            <Text style={styles.amountTotalValue}>
              {formatPaiseToInr(order.totalPaise)}
            </Text>
          </View>
        </View>

        <Text style={styles.sessionNote}>
          {order.isLiveOrder
            ? 'Live status updates automatically as the canteen accepts and prepares your order.'
            : 'Developer preview mode: offline order stored in current session only.'}
        </Text>
      </ScrollView>

      {/* Bottom Action Buttons */}
      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom + 14, 22) },
        ]}>
        <Pressable
          onPress={() => router.replace('/(tabs)/orders')}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="View Orders">
          <Text style={styles.primaryBtnText}>View Orders</Text>
        </Pressable>

        <Pressable
          onPress={() => router.replace('/(tabs)')}
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Back to Home">
          <Text style={styles.secondaryBtnText}>Back to Home</Text>
        </Pressable>
      </View>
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
    paddingHorizontal: 22,
    paddingBottom: 24,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    alignItems: 'center',
  },
  headerPending: {
    backgroundColor: '#B45309',
  },
  successIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 232, 230, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  headerTitle: {
    color: '#FAF9F4',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerSub: {
    color: 'rgba(250, 249, 244, 0.92)',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    gap: 14,
  },
  prototypeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  prototypeBannerText: {
    flex: 1,
    color: ColorTokens.brand.textPrimary,
    fontSize: 12.5,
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
  pendingRecoveryCard: {
    backgroundColor: '#FEF3C7',
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    padding: 18,
    gap: 10,
  },
  pendingRecoveryTitle: {
    color: '#92400E',
    fontSize: 16,
    fontWeight: '800',
  },
  pendingRecoveryDesc: {
    color: '#78350F',
    fontSize: 13,
    lineHeight: 18,
  },
  pendingActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  secondaryMiniBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E1DC',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    marginTop: 4,
  },
  secondaryMiniBtnText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  tokenCard: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: ColorTokens.brand.accentBorder,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  tokenTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tokenLabel: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  statusBadge: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusBadgeText: {
    color: '#FAF9F4',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tokenValue: {
    color: ColorTokens.brand.primary,
    fontSize: 44,
    fontWeight: '800',
    fontFamily: Fonts.mono,
    letterSpacing: 2,
    marginVertical: 2,
  },
  tokenMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  prepPillText: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  trackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    marginTop: 4,
  },
  trackBtnText: {
    color: '#FAF9F4',
    fontSize: 13,
    fontWeight: '700',
  },
  detailsCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 10,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailLabel: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    fontWeight: '500',
  },
  detailValue: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
    textAlign: 'right',
    flexShrink: 1,
  },
  detailValueSecondary: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'right',
    flex: 1,
  },
  detailMono: {
    color: ColorTokens.brand.primary,
    fontSize: 13,
    fontWeight: '800',
    fontFamily: Fonts.mono,
  },
  paymentBadge: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  paymentBadgePaid: {
    backgroundColor: '#D1FAE5',
    borderColor: '#6EE7B7',
  },
  paymentBadgeCancelled: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  paymentBadgeText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 12,
    fontWeight: '800',
  },
  paymentBadgeTextPaid: {
    color: '#065F46',
  },
  paymentBadgeTextCancelled: {
    color: '#991B1B',
  },
  itemsHeading: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  itemRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  itemName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    paddingRight: 8,
  },
  itemTotal: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  amountDivider: {
    height: 1,
    backgroundColor: ColorTokens.surface.divider,
    marginVertical: 2,
  },
  amountTotalLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  amountTotalValue: {
    color: ColorTokens.brand.primary,
    fontSize: 18,
    fontWeight: '800',
  },
  sessionNote: {
    color: ColorTokens.text.muted,
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 17,
    paddingHorizontal: 8,
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: ColorTokens.brand.background,
    borderTopWidth: 1,
    borderTopColor: ColorTokens.surface.divider,
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: ColorTokens.brand.primary,
    borderRadius: Radii.md,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FAF9F4',
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    borderRadius: Radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '700',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10,
  },
  emptyTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  emptySub: {
    color: ColorTokens.text.secondary,
    fontSize: 14,
    textAlign: 'center',
  },
  emptyBtn: {
    paddingHorizontal: 26,
    marginTop: 6,
  },
  pressed: {
    opacity: 0.86,
  },
});

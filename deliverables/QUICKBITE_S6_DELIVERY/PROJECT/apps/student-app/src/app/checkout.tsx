import { formatPaiseToInr } from '@quickbite/shared';
import { type Href, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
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
import { ColorTokens, Radii } from '@/constants/theme';
import { startCashfreeNativeCheckout } from '@/services/cashfree-service';
import { useAuth } from '@/state/auth-context';
import { useCart } from '@/state/cart-context';

type CheckoutPhase =
  | 'idle'
  | 'creating_order'
  | 'checkout_open'
  | 'verifying'
  | 'authorized_pending'
  | 'failed'
  | 'cancelled';

function createCheckoutIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();
  const {
    cartCanteen,
    cartItems,
    totalItems,
    subtotalPaise,
    chargesPaise,
    totalPaise,
    isLiveCatalog,
    validateCartForCheckout,
    startCashfreeCheckout,
    verifyCashfreePayment,
    syncPaymentStatus,
  } = useCart();

  const [phase, setPhase] = useState<CheckoutPhase>('idle');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [pendingOrder, setPendingOrder] = useState<{
    orderId: string;
    orderNumber: string;
    cfOrderId?: string;
  } | null>(null);

  const submittingRef = useRef(false);
  const checkoutCleanupRef = useRef<(() => void) | null>(null);
  const idempotencyKeyRef = useRef<string>(createCheckoutIdempotencyKey());
  const cartSignature = `${cartCanteen?.id ?? 'none'}:${cartItems
    .map((entry) => `${entry.item.id}=${entry.quantity}`)
    .join(',')}`;
  const lastSignatureRef = useRef<string>(cartSignature);

  useEffect(() => {
    return () => {
      checkoutCleanupRef.current?.();
      checkoutCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (lastSignatureRef.current !== cartSignature) {
      lastSignatureRef.current = cartSignature;
      idempotencyKeyRef.current = createCheckoutIdempotencyKey();
      setPendingOrder(null);
      setPhase('idle');
      setFeedbackMessage(null);
    }
  }, [cartSignature]);

  const validation = validateCartForCheckout();
  const isCartBlocked = cartItems.length === 0 || !cartCanteen || !validation.ok;
  const isBusy =
    phase === 'creating_order' ||
    phase === 'checkout_open' ||
    phase === 'verifying';

  const runCashfreeFlow = async (forceNewAttempt = false) => {
    if (submittingRef.current || isBusy) return;

    if (!isAuthenticated) {
      setPhase('failed');
      setFeedbackMessage(
        'Please sign in with your QuickBite student account before paying online.'
      );
      return;
    }

    const currentValidation = validateCartForCheckout();
    if (!currentValidation.ok || !cartCanteen) {
      setPhase('failed');
      setFeedbackMessage(
        currentValidation.ok
          ? 'Selected canteen is unavailable.'
          : currentValidation.reason
      );
      return;
    }

    submittingRef.current = true;
    setPhase('creating_order');
    setFeedbackMessage(null);

    try {
      const created = await startCashfreeCheckout({
        idempotencyKey: pendingOrder ? undefined : idempotencyKeyRef.current,
        retryOrderId: pendingOrder?.orderId,
        forceNewAttempt,
      });

      if (!created.ok) {
        submittingRef.current = false;
        setPhase('failed');
        setFeedbackMessage(created.message);
        return;
      }

      setPendingOrder({
        orderId: created.orderId,
        orderNumber: created.orderNumber,
        cfOrderId: created.cf_order_id,
      });

      if (created.alreadyCaptured) {
        idempotencyKeyRef.current = createCheckoutIdempotencyKey();
        submittingRef.current = false;
        router.replace({
          pathname: '/order-confirmation',
          params: { orderId: created.orderId },
        });
        return;
      }

      if (created.alreadyAuthorized) {
        submittingRef.current = false;
        setPhase('authorized_pending');
        setFeedbackMessage(
          'Your payment is authorized and awaiting final bank capture confirmation.'
        );
        return;
      }

      setPhase('checkout_open');

      const { promise, cleanup } = startCashfreeNativeCheckout({
        cfOrderId: created.cf_order_id,
        paymentSessionId: created.payment_session_id,
        environment: created.environment,
      });
      checkoutCleanupRef.current = cleanup;

      const checkoutRes = await promise;
      checkoutCleanupRef.current = null;

      if (!checkoutRes.ok) {
        // Reconcile once with Cashfree server-side in case payment finished before SDK error/drop
        const recon = await syncPaymentStatus(created.orderId);
        if (
          recon.ok &&
          String(recon.order.payment_status ?? '') === 'CAPTURED'
        ) {
          idempotencyKeyRef.current = createCheckoutIdempotencyKey();
          submittingRef.current = false;
          router.replace({
            pathname: '/order-confirmation',
            params: { orderId: created.orderId },
          });
          return;
        }

        submittingRef.current = false;
        setPhase(checkoutRes.cancelled ? 'cancelled' : 'failed');
        setFeedbackMessage(checkoutRes.message);
        return;
      }

      // Cashfree SDK onVerify() only indicates UI flow completed — verify PAID status server-side!
      setPhase('verifying');

      const verifyRes = await verifyCashfreePayment({
        orderId: created.orderId,
        cfOrderId: checkoutRes.cfOrderId || created.cf_order_id,
      });

      if (!verifyRes.ok) {
        submittingRef.current = false;
        setPhase('failed');
        setFeedbackMessage(verifyRes.message);
        return;
      }

      if (verifyRes.captured) {
        idempotencyKeyRef.current = createCheckoutIdempotencyKey();
        submittingRef.current = false;
        router.replace({
          pathname: '/order-confirmation',
          params: { orderId: created.orderId },
        });
        return;
      }

      submittingRef.current = false;
      setPhase('authorized_pending');
      setFeedbackMessage(
        verifyRes.message ||
          'Payment authorized. Waiting for final capture confirmation.'
      );
    } catch (err) {
      submittingRef.current = false;
      setPhase('failed');
      setFeedbackMessage(
        err instanceof Error
          ? err.message
          : 'Unable to complete online payment. Please try again.'
      );
    }
  };

  const handleCheckStatus = async () => {
    if (!pendingOrder || isBusy) return;
    submittingRef.current = true;
    setPhase('verifying');
    setFeedbackMessage(null);
    try {
      const statusRes = await syncPaymentStatus(pendingOrder.orderId);
      if (!statusRes.ok) {
        setPhase('failed');
        setFeedbackMessage(statusRes.message);
        return;
      }
      const payStatus = String(statusRes.order.payment_status ?? '');
      if (payStatus === 'CAPTURED') {
        idempotencyKeyRef.current = createCheckoutIdempotencyKey();
        router.replace({
          pathname: '/order-confirmation',
          params: { orderId: pendingOrder.orderId },
        });
        return;
      }
      if (payStatus === 'AUTHORIZED') {
        setPhase('authorized_pending');
        setFeedbackMessage(
          'Payment is still awaiting final capture from Cashfree.'
        );
        return;
      }
      setPhase('failed');
      setFeedbackMessage(
        payStatus === 'FAILED'
          ? 'Gateway reported payment failed. You can safely retry below.'
          : 'No captured payment recorded yet for this order. Tap Retry Payment to continue.'
      );
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top + 8, 18) }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          disabled={isBusy}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Go back to cart">
          <AppIcon name="back" size={22} color={ColorTokens.brand.textPrimary} />
        </Pressable>

        <Text style={styles.topTitle}>Checkout</Text>

        <View style={[styles.samplePill, isLiveCatalog && styles.livePill]}>
          <Text
            style={[
              styles.samplePillText,
              isLiveCatalog && styles.livePillText,
            ]}>
            Cashfree Online
          </Text>
        </View>
      </View>

      {isCartBlocked ? (
        <View style={styles.emptyState}>
          <View
            style={[
              styles.emptyIconCircle,
              cartItems.length > 0 && styles.blockedIconCircle,
            ]}>
            <AppIcon
              name={cartItems.length > 0 ? 'error' : 'bag'}
              size={28}
              color={
                cartItems.length > 0 ? '#B91C1C' : ColorTokens.brand.primary
              }
            />
          </View>
          <Text style={styles.emptyTitle}>
            {cartItems.length === 0
              ? 'Your cart is empty'
              : 'Checkout unavailable'}
          </Text>
          <Text style={styles.emptySub}>
            {validation.ok
              ? 'Add at least one item from a campus canteen before paying.'
              : validation.reason}
          </Text>
          <Pressable
            onPress={() => router.replace('/cart')}
            style={({ pressed }) => [
              styles.primaryBtn,
              styles.emptyCta,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Back to Cart">
            <Text style={styles.primaryBtnText}>Back to Cart</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            {!isAuthenticated ? (
              <View style={styles.authPromptBanner}>
                <AppIcon name="lock" size={16} color={ColorTokens.brand.primaryDark} />
                <View style={styles.authPromptTextWrap}>
                  <Text style={styles.authPromptTitle}>
                    Sign in required for online payment
                  </Text>
                  <Text style={styles.authPromptSub}>
                    Your cart is saved on this device. Sign in to verify pricing and pay via Cashfree.
                  </Text>
                </View>
                <Pressable
                  onPress={() => router.push('/(auth)/login' as Href)}
                  style={({ pressed }) => [
                    styles.signInMiniBtn,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.signInMiniBtnText}>Sign In</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.verifiedNotice}>
                <AppIcon
                  name="verifiedUser"
                  size={16}
                  color={ColorTokens.brand.primaryDark}
                />
                <Text style={styles.verifiedNoticeText}>
                  Server-verified INR pricing • Order enters kitchen queue only after payment capture
                </Text>
              </View>
            )}

            {phase === 'verifying' || phase === 'creating_order' || phase === 'checkout_open' ? (
              <View style={styles.processingBanner} accessibilityRole="progressbar">
                <ActivityIndicator size="small" color={ColorTokens.brand.primary} />
                <Text style={styles.processingBannerText}>
                  {phase === 'creating_order'
                    ? 'Calculating verified total & creating Cashfree order...'
                    : phase === 'checkout_open'
                      ? 'Cashfree checkout open — complete payment in the payment sheet...'
                      : 'Verifying Cashfree payment status with QuickBite backend...'}
                </Text>
              </View>
            ) : null}

            {feedbackMessage && (phase === 'failed' || phase === 'cancelled' || phase === 'authorized_pending') ? (
              <View
                style={[
                  styles.errorBanner,
                  phase === 'cancelled' && styles.warningBanner,
                  phase === 'authorized_pending' && styles.warningBanner,
                ]}
                accessibilityRole="alert">
                <AppIcon
                  name={phase === 'authorized_pending' ? 'clock' : 'error'}
                  size={16}
                  color={phase === 'failed' ? '#B91C1C' : '#92400E'}
                />
                <View style={styles.feedbackBody}>
                  <Text
                    style={[
                      styles.errorBannerText,
                      phase !== 'failed' && styles.warningBannerText,
                    ]}>
                    {feedbackMessage}
                  </Text>
                  {pendingOrder ? (
                    <View style={styles.recoveryActionsRow}>
                      <Pressable
                        onPress={() => void handleCheckStatus()}
                        style={({ pressed }) => [
                          styles.recoveryChipBtn,
                          pressed && styles.pressed,
                        ]}>
                        <Text style={styles.recoveryChipText}>
                          Check Payment Status
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/order-tracking',
                            params: { orderId: pendingOrder.orderId },
                          })
                        }
                        style={({ pressed }) => [
                          styles.recoveryChipBtn,
                          pressed && styles.pressed,
                        ]}>
                        <Text style={styles.recoveryChipText}>
                          View Pending Order ({pendingOrder.orderNumber})
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Pickup Details */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionIconBox}>
                  <AppIcon name="storefront" size={18} color={ColorTokens.brand.primary} />
                </View>
                <Text style={styles.sectionTitle}>Pickup Details</Text>
              </View>

              <Text style={styles.canteenName}>{cartCanteen.name}</Text>
              <View style={styles.locationRow}>
                <AppIcon name="location" size={14} color={ColorTokens.text.secondary} />
                <Text style={styles.locationText}>
                  {cartCanteen.campusLabel} • {cartCanteen.locationLabel}
                </Text>
              </View>

              <View style={styles.pickupEstimatePill}>
                <AppIcon name="clock" size={14} color={ColorTokens.brand.primaryDark} />
                <Text style={styles.pickupEstimateText}>
                  Est. preparation: ~{cartCanteen.estimatedPickupMinutes} min after payment capture
                </Text>
              </View>
            </View>

            {/* Order Summary */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionIconBox}>
                  <AppIcon name="receipt" size={18} color={ColorTokens.brand.primary} />
                </View>
                <Text style={styles.sectionTitle}>
                  Order Summary ({totalItems} {totalItems === 1 ? 'item' : 'items'})
                </Text>
              </View>

              <View style={styles.itemsGroup}>
                {cartItems.map(({ item, quantity, lineTotalPaise }, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.summaryRow,
                      idx < cartItems.length - 1 && styles.summaryRowDivider,
                    ]}>
                    <View style={styles.summaryLeft}>
                      <Text style={styles.summaryItemName}>
                        {quantity} × {item.name}
                      </Text>
                      <Text style={styles.summaryUnitPrice}>
                        {formatPaiseToInr(item.pricePaise)} each
                      </Text>
                    </View>
                    <Text style={styles.summaryLineTotal}>
                      {formatPaiseToInr(lineTotalPaise)}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.totalsBox}>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Subtotal</Text>
                  <Text style={styles.totalValue}>
                    {formatPaiseToInr(subtotalPaise)}
                  </Text>
                </View>
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Platform & packaging</Text>
                  <Text style={styles.totalValue}>
                    {formatPaiseToInr(chargesPaise)}
                  </Text>
                </View>
                <View style={styles.totalsDivider} />
                <View style={styles.totalRow}>
                  <Text style={styles.finalLabel}>Total payable (INR)</Text>
                  <Text style={styles.finalValue}>
                    {formatPaiseToInr(totalPaise)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Payment Method (Online Cashfree Only for ADCET Pilot) */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionIconBox}>
                  <AppIcon name="wallet" size={18} color={ColorTokens.brand.primary} />
                </View>
                <Text style={styles.sectionTitle}>Payment Method</Text>
              </View>

              <View
                style={[styles.paymentOption, styles.paymentOptionActive]}
                accessibilityRole="radio"
                accessibilityState={{ checked: true }}>
                <View style={styles.paymentOptionLeft}>
                  <AppIcon name="payments" size={20} color={ColorTokens.brand.primary} />
                  <View style={styles.paymentTextWrap}>
                    <View style={styles.paymentTitleRow}>
                      <Text style={styles.paymentTitle}>Pay Online (Cashfree)</Text>
                      <View style={styles.activeMethodBadge}>
                        <Text style={styles.activeMethodBadgeText}>Pilot Required</Text>
                      </View>
                    </View>
                    <Text style={styles.paymentSub}>
                      Pay via UPI, cards, or netbanking in Cashfree Sandbox Mode. Verified orders start preparing right away.
                    </Text>
                  </View>
                </View>
                <View style={[styles.radioOuter, styles.radioOuterActive]}>
                  <View style={styles.radioInner} />
                </View>
              </View>

              <View style={[styles.paymentOption, styles.paymentOptionDisabled]}>
                <View style={styles.paymentOptionLeft}>
                  <AppIcon name="lock" size={18} color={ColorTokens.text.muted} />
                  <View style={styles.paymentTextWrap}>
                    <Text style={styles.paymentTitleDisabled}>
                      Pay at Counter — Disabled for Pilot
                    </Text>
                    <Text style={styles.paymentSub}>
                      Cash on counter is turned off for ADCET pilot orders. Only online Cashfree payments are accepted.
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </ScrollView>

          <View
            style={[
              styles.bottomFooter,
              { paddingBottom: Math.max(insets.bottom + 14, 22) },
            ]}>
            <View style={styles.amountBar}>
              <Text style={styles.amountBarLabel}>Payable via Cashfree</Text>
              <Text style={styles.amountBarValue}>
                {formatPaiseToInr(totalPaise)}
              </Text>
            </View>

            <Pressable
              onPress={() => void runCashfreeFlow(phase === 'failed')}
              disabled={isBusy}
              style={({ pressed }) => [
                styles.primaryBtn,
                isBusy && styles.primaryBtnDisabled,
                pressed && !isBusy && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: isBusy }}
              accessibilityLabel={`Pay ${formatPaiseToInr(totalPaise)} online with Cashfree`}>
              {isBusy ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color="#FAF9F4" />
                  <Text style={styles.primaryBtnText}>
                    {phase === 'creating_order'
                      ? 'Creating order...'
                      : phase === 'checkout_open'
                        ? 'Opening Cashfree...'
                        : 'Verifying payment...'}
                  </Text>
                </View>
              ) : (
                <Text style={styles.primaryBtnText}>
                  {pendingOrder && (phase === 'failed' || phase === 'cancelled')
                    ? `Retry Payment • ${formatPaiseToInr(totalPaise)}`
                    : `Pay Online • ${formatPaiseToInr(totalPaise)}`}
                </Text>
              )}
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
  },
  topBar: {
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  samplePill: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  livePill: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderColor: ColorTokens.brand.accentBorder,
  },
  samplePillText: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  livePillText: {
    color: ColorTokens.brand.primaryDark,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 20,
    gap: 14,
  },
  verifiedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
  },
  verifiedNoticeText: {
    flex: 1,
    color: ColorTokens.brand.primaryDark,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16.5,
  },
  processingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  processingBannerText: {
    flex: 1,
    color: ColorTokens.brand.primaryDark,
    fontSize: 12.5,
    fontWeight: '700',
  },
  authPromptBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: ColorTokens.brand.primary,
  },
  authPromptTextWrap: {
    flex: 1,
    gap: 2,
  },
  authPromptTitle: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 13,
    fontWeight: '800',
  },
  authPromptSub: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 12,
    lineHeight: 17,
  },
  signInMiniBtn: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.sm,
  },
  signInMiniBtnText: {
    color: '#FAF9F4',
    fontSize: 12.5,
    fontWeight: '800',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  warningBanner: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  feedbackBody: {
    flex: 1,
    gap: 8,
  },
  errorBannerText: {
    color: '#991B1B',
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 17,
  },
  warningBannerText: {
    color: '#92400E',
  },
  recoveryActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  recoveryChipBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E1DC',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  recoveryChipText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  sectionCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  canteenName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
    flex: 1,
  },
  pickupEstimatePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ColorTokens.brand.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  pickupEstimateText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 12,
    fontWeight: '700',
  },
  itemsGroup: {
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  summaryRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  summaryLeft: {
    flex: 1,
    paddingRight: 8,
  },
  summaryItemName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  summaryUnitPrice: {
    color: ColorTokens.text.muted,
    fontSize: 12,
    marginTop: 1,
  },
  summaryLineTotal: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  totalsBox: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    padding: 12,
    gap: 6,
    marginTop: 4,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 13.5,
    fontWeight: '600',
  },
  totalValue: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 14,
    fontWeight: '700',
  },
  totalsDivider: {
    height: 1,
    backgroundColor: 'rgba(217, 43, 36, 0.16)',
    marginVertical: 2,
  },
  finalLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  finalValue: {
    color: ColorTokens.brand.primary,
    fontSize: 17,
    fontWeight: '800',
  },
  paymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1.2,
    borderColor: ColorTokens.surface.divider,
    backgroundColor: ColorTokens.brand.background,
    gap: 10,
  },
  paymentOptionActive: {
    borderColor: ColorTokens.brand.primary,
    backgroundColor: ColorTokens.brand.accentSoft,
  },
  paymentOptionDisabled: {
    backgroundColor: ColorTokens.surface.cardElevated,
    opacity: 0.72,
  },
  paymentOptionLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
  },
  paymentTextWrap: {
    flex: 1,
    gap: 2,
  },
  paymentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  paymentTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '800',
  },
  paymentTitleDisabled: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  activeMethodBadge: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  activeMethodBadgeText: {
    color: '#FAF9F4',
    fontSize: 10.5,
    fontWeight: '800',
  },
  paymentSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12,
    lineHeight: 16.5,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: ColorTokens.text.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: ColorTokens.brand.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: ColorTokens.brand.primary,
  },
  bottomFooter: {
    paddingHorizontal: 18,
    paddingTop: 12,
    backgroundColor: ColorTokens.brand.background,
    borderTopWidth: 1,
    borderTopColor: ColorTokens.surface.divider,
    gap: 10,
  },
  amountBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  amountBarLabel: {
    color: ColorTokens.text.secondary,
    fontSize: 14,
    fontWeight: '600',
  },
  amountBarValue: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 22,
    fontWeight: '800',
  },
  primaryBtn: {
    backgroundColor: ColorTokens.brand.primary,
    borderRadius: Radii.md,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: {
    opacity: 0.78,
  },
  primaryBtnText: {
    color: '#FAF9F4',
    fontSize: 17,
    fontWeight: '800',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  blockedIconCircle: {
    backgroundColor: '#FEE2E2',
  },
  emptyTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySub: {
    color: ColorTokens.text.secondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 4,
  },
  emptyCta: {
    paddingHorizontal: 28,
  },
  pressed: {
    opacity: 0.85,
  },
});

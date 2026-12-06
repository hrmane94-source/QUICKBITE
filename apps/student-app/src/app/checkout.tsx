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
import { useAuth } from '@/state/auth-context';
import { useCart } from '@/state/cart-context';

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
    placeOrder,
  } = useCart();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createCheckoutIdempotencyKey());
  const cartSignature = `${cartCanteen?.id ?? 'none'}:${cartItems
    .map((entry) => `${entry.item.id}=${entry.quantity}`)
    .join(',')}`;
  const lastSignatureRef = useRef<string>(cartSignature);

  useEffect(() => {
    if (lastSignatureRef.current !== cartSignature) {
      lastSignatureRef.current = cartSignature;
      idempotencyKeyRef.current = createCheckoutIdempotencyKey();
    }
  }, [cartSignature]);

  const validation = validateCartForCheckout();
  const isCartBlocked = cartItems.length === 0 || !cartCanteen || !validation.ok;

  const handlePlaceOrder = async () => {
    if (submittingRef.current || isSubmitting) return;

    const currentValidation = validateCartForCheckout();
    if (!currentValidation.ok) {
      setSubmitError(currentValidation.reason);
      return;
    }

    setSubmitError(null);
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const result = await placeOrder(
        'PAY_AT_COUNTER',
        idempotencyKeyRef.current
      );
      if (result.ok) {
        idempotencyKeyRef.current = createCheckoutIdempotencyKey();
        router.replace({
          pathname: '/order-confirmation',
          params: { orderId: result.order.id },
        });
      } else {
        submittingRef.current = false;
        setIsSubmitting(false);
        setSubmitError(result.reason);
      }
    } catch (err) {
      submittingRef.current = false;
      setIsSubmitting(false);
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not place your order. Please try again.'
      );
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top + 8, 18) }]}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          disabled={isSubmitting}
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
            {isLiveCatalog ? 'Pay at Counter' : 'Dev Preview'}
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
                cartItems.length > 0 ? '#991B1B' : ColorTokens.brand.primary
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
              ? 'Add at least one item from a campus canteen before placing an order.'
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
                <AppIcon name="lock" size={16} color={ColorTokens.brand.primary} />
                <View style={styles.authPromptTextWrap}>
                  <Text style={styles.authPromptTitle}>
                    {isLiveCatalog
                      ? 'Sign in required to place live orders'
                      : 'Developer preview mode'}
                  </Text>
                  <Text style={styles.authPromptSub}>
                    {isLiveCatalog
                      ? 'Your cart is saved on this device. Sign in to send this order to the canteen kitchen.'
                      : 'Supabase env is not configured; dev mode allows offline preview orders.'}
                  </Text>
                </View>
                {isLiveCatalog ? (
                  <Pressable
                    onPress={() => router.push('/(auth)/login' as Href)}
                    style={({ pressed }) => [
                      styles.signInMiniBtn,
                      pressed && styles.pressed,
                    ]}>
                    <Text style={styles.signInMiniBtnText}>Sign In</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={styles.prototypeNotice}>
                <AppIcon name="verifiedUser" size={16} color={ColorTokens.brand.primary} />
                <Text style={styles.prototypeNoticeText}>
                  Live canteen order • Server-verified prices & instant pickup token
                </Text>
              </View>
            )}

            {submitError ? (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <AppIcon name="error" size={16} color="#991B1B" />
                <Text style={styles.errorBannerText}>{submitError}</Text>
              </View>
            ) : null}

            {/* Pickup Information */}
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
                <AppIcon name="clock" size={14} color={ColorTokens.brand.primary} />
                <Text style={styles.pickupEstimateText}>
                  Est. preparation: ~{cartCanteen.estimatedPickupMinutes} min
                </Text>
              </View>

              <Text style={styles.pickupExplain}>
                You will receive a digital pickup token immediately after placing your order. Show the token at the canteen counter once your order is ready.
              </Text>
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
                  <Text style={styles.finalLabel}>Total payable</Text>
                  <Text style={styles.finalValue}>
                    {formatPaiseToInr(totalPaise)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Payment Method */}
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
                      <Text style={styles.paymentTitle}>Pay at Counter</Text>
                      <View style={styles.activeMethodBadge}>
                        <Text style={styles.activeMethodBadgeText}>Pilot Active</Text>
                      </View>
                    </View>
                    <Text style={styles.paymentSub}>
                      Pay directly by cash or UPI QR when collecting your order at the canteen counter.
                    </Text>
                  </View>
                </View>
                <View style={[styles.radioOuter, styles.radioOuterActive]}>
                  <View style={styles.radioInner} />
                </View>
              </View>

              <Pressable
                disabled
                style={[styles.paymentOption, styles.paymentOptionDisabled]}
                accessibilityRole="radio"
                accessibilityState={{ checked: false, disabled: true }}
                accessibilityLabel="Online UPI coming soon, disabled for pilot">
                <View style={styles.paymentOptionLeft}>
                  <AppIcon name="wallet" size={20} color={ColorTokens.text.muted} />
                  <View style={styles.paymentTextWrap}>
                    <View style={styles.paymentTitleRow}>
                      <Text style={styles.paymentTitleDisabled}>
                        Online UPI (Coming Soon — Pay at Counter for Pilot)
                      </Text>
                    </View>
                    <Text style={styles.paymentSub}>
                      In-app UPI gateway is disabled for the campus pilot. Use Pay at Counter above.
                    </Text>
                  </View>
                </View>
                <View style={styles.radioOuter} />
              </Pressable>
            </View>
          </ScrollView>

          {/* Bottom Confirmation Bar */}
          <View
            style={[
              styles.bottomFooter,
              { paddingBottom: Math.max(insets.bottom + 14, 22) },
            ]}>
            <View style={styles.amountBar}>
              <Text style={styles.amountBarLabel}>Due at counter</Text>
              <Text style={styles.amountBarValue}>
                {formatPaiseToInr(totalPaise)}
              </Text>
            </View>

            <Pressable
              onPress={() => void handlePlaceOrder()}
              disabled={isSubmitting}
              style={({ pressed }) => [
                styles.primaryBtn,
                isSubmitting && styles.primaryBtnDisabled,
                pressed && !isSubmitting && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: isSubmitting }}
              accessibilityLabel={`Place order for ${formatPaiseToInr(totalPaise)}`}>
              {isSubmitting ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color="#FAF9F4" />
                  <Text style={styles.primaryBtnText}>Placing order...</Text>
                </View>
              ) : (
                <Text style={styles.primaryBtnText}>Place Order</Text>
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
    borderColor: ColorTokens.brand.accent,
  },
  samplePillText: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  livePillText: {
    color: ColorTokens.brand.primary,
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
  prototypeNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
  },
  prototypeNoticeText: {
    flex: 1,
    color: ColorTokens.brand.primary,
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
    color: ColorTokens.brand.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  authPromptSub: {
    color: ColorTokens.brand.primary,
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
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorBannerText: {
    flex: 1,
    color: '#991B1B',
    fontSize: 12.5,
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
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  pickupExplain: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 18,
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
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  totalValue: {
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  totalsDivider: {
    height: 1,
    backgroundColor: 'rgba(7, 59, 58, 0.14)',
    marginVertical: 2,
  },
  finalLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  finalValue: {
    color: ColorTokens.brand.textPrimary,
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
    opacity: 0.7,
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
    color: ColorTokens.brand.accent,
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

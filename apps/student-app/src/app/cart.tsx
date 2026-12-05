import { formatPaiseToInr } from '@quickbite/shared';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { FoodThumbnail } from '@/components/food-thumbnail';
import { ColorTokens, Radii } from '@/constants/theme';
import { MAX_CART_ITEM_QUANTITY, useCart } from '@/state/cart-context';
import { inMemoryCartPersistence } from '@/storage/cart-persistence';

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const {
    cartCanteen,
    cartItems,
    subtotalPaise,
    chargesPaise,
    totalPaise,
    totalItems,
    incrementItem,
    decrementItem,
    removeItem,
    clearCart,
    validateCartForCheckout,
  } = useCart();

  const validation = validateCartForCheckout();
  const canCheckout = validation.ok;

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top + 8, 18) }]}>
      {/* Subtle decorative corner accent */}
      <View style={styles.decorCircle} pointerEvents="none" />

      {/* Top Navigation */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <AppIcon name="back" size={22} color={ColorTokens.brand.textPrimary} />
        </Pressable>

        <View style={styles.topRightActions}>
          <View style={styles.previewBadge}>
            <Text style={styles.previewBadgeText}>Sample cart</Text>
          </View>
          {cartItems.length > 0 && (
            <Pressable
              onPress={clearCart}
              style={({ pressed }) => [styles.clearTopBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Clear entire cart">
              <Text style={styles.clearTopBtnText}>Clear cart</Text>
            </Pressable>
          )}
        </View>
      </View>

      <Text style={styles.pageTitle}>Your order</Text>

      {cartItems.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconCircle}>
            <AppIcon name="bag" size={30} color={ColorTokens.brand.primary} />
          </View>
          <Text style={styles.emptyTitle}>Your sample cart is empty</Text>
          <Text style={styles.emptySubtitle}>
            Pick a canteen on campus and tap ADD on any dish to preview your order.
          </Text>
          <Pressable
            onPress={() => router.replace('/')}
            style={({ pressed }) => [styles.primaryBtn, styles.emptyCta, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Browse Canteens">
            <Text style={styles.primaryBtnText}>Browse Canteens</Text>
          </Pressable>
          <Text style={styles.sessionNoticeEmpty}>
            {inMemoryCartPersistence.modeLabel}
          </Text>
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            {/* Cart Validation Warning Banner */}
            {!validation.ok && (
              <View style={styles.warningBanner} accessibilityRole="alert">
                <AppIcon name="error" size={18} color="#991B1B" />
                <View style={styles.warningTextWrap}>
                  <Text style={styles.warningTitle}>
                    {validation.isCanteenClosed
                      ? 'Canteen currently closed'
                      : 'Cart needs attention'}
                  </Text>
                  <Text style={styles.warningBody}>{validation.reason}</Text>
                </View>
              </View>
            )}

            {/* Selected Canteen Summary Card */}
            {cartCanteen && (
              <Pressable
                onPress={() => router.push(`/canteen/${cartCanteen.id}`)}
                style={({ pressed }) => [styles.canteenCard, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Return to ${cartCanteen.name} menu`}>
                <View style={styles.canteenCardLeft}>
                  <View style={styles.canteenIconWrap}>
                    <AppIcon name="storefront" size={22} color={ColorTokens.brand.primary} />
                  </View>
                  <View style={styles.canteenTextWrap}>
                    <View style={styles.canteenTitleRow}>
                      <Text style={styles.canteenName}>{cartCanteen.name}</Text>
                      {cartCanteen.isOpen === false && (
                        <View style={styles.closedBadge}>
                          <Text style={styles.closedBadgeText}>Closed</Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.pickupRow}>
                      <AppIcon name="clock" size={13} color={ColorTokens.brand.primary} />
                      <Text style={styles.pickupText}>
                        Est. pickup in ~{cartCanteen.estimatedPickupMinutes} min (sample)
                      </Text>
                    </View>
                  </View>
                </View>
                <AppIcon name="chevronRight" size={20} color={ColorTokens.brand.primary} />
              </Pressable>
            )}

            {/* Cart Line Items */}
            <View style={styles.itemsList}>
              {cartItems.map(({ item, quantity, lineTotalPaise }, idx) => {
                const isAtMax = quantity >= MAX_CART_ITEM_QUANTITY;
                const isUnavailable =
                  !item.isAvailable ||
                  (!validation.ok &&
                    validation.unavailableItemIds.includes(item.id));

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.itemRow,
                      idx < cartItems.length - 1 && styles.itemRowDivider,
                    ]}>
                    <FoodThumbnail
                      variant={item.visualVariant}
                      isVeg={item.isVeg}
                      size={76}
                      muted={isUnavailable}
                    />

                    <View style={styles.itemMiddle}>
                      <View style={styles.itemTitleRow}>
                        <Text
                          style={[
                            styles.itemTitle,
                            isUnavailable && styles.itemTitleMuted,
                          ]}
                          numberOfLines={1}>
                          {item.name}
                        </Text>
                        {isUnavailable && (
                          <View style={styles.unavailableChip}>
                            <Text style={styles.unavailableChipText}>
                              Unavailable
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.unitHint}>
                        {formatPaiseToInr(item.pricePaise)} each • Max{' '}
                        {MAX_CART_ITEM_QUANTITY} per item
                      </Text>
                      <Text style={styles.itemPrice}>
                        {formatPaiseToInr(lineTotalPaise)}
                      </Text>
                    </View>

                    <View style={styles.itemRight}>
                      <Pressable
                        onPress={() => removeItem(item.id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.name}`}>
                        <AppIcon name="close" size={18} color={ColorTokens.text.secondary} />
                      </Pressable>

                      <View style={styles.stepper}>
                        <Pressable
                          onPress={() => decrementItem(item.id)}
                          hitSlop={6}
                          style={styles.stepperBtn}
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease ${item.name} quantity`}>
                          <AppIcon name="remove" size={15} color={ColorTokens.brand.primary} />
                        </Pressable>
                        <Text style={styles.stepperCount}>{quantity}</Text>
                        <Pressable
                          onPress={() => incrementItem(item.id)}
                          disabled={isAtMax || isUnavailable}
                          hitSlop={6}
                          style={[
                            styles.stepperBtn,
                            (isAtMax || isUnavailable) && styles.stepperBtnDisabled,
                          ]}
                          accessibilityRole="button"
                          accessibilityState={{ disabled: isAtMax || isUnavailable }}
                          accessibilityLabel={`Increase ${item.name} quantity`}>
                          <AppIcon
                            name="add"
                            size={15}
                            color={
                              isAtMax || isUnavailable
                                ? ColorTokens.text.muted
                                : ColorTokens.brand.primary
                            }
                          />
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Subtle Session Persistence Notice */}
            <View style={styles.sessionBanner}>
              <AppIcon name="shield" size={14} color={ColorTokens.text.secondary} />
              <Text style={styles.sessionBannerText}>
                Session memory cart — disk persistence coming in S5 (
                {inMemoryCartPersistence.modeLabel})
              </Text>
            </View>
          </ScrollView>

          {/* Bottom Summary & Proceed to Checkout */}
          <View
            style={[
              styles.bottomFooter,
              { paddingBottom: Math.max(insets.bottom + 14, 22) },
            ]}>
            <View style={styles.billBox}>
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>
                  Subtotal ({totalItems} {totalItems === 1 ? 'item' : 'items'})
                </Text>
                <Text style={styles.billValue}>
                  {formatPaiseToInr(subtotalPaise)}
                </Text>
              </View>

              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Sample charges</Text>
                <Text style={styles.billValue}>
                  {formatPaiseToInr(chargesPaise)}
                </Text>
              </View>

              <View style={styles.billDivider} />

              <View style={styles.billRow}>
                <Text style={styles.totalLabel}>Final payable (sample)</Text>
                <Text style={styles.totalValue}>
                  {formatPaiseToInr(totalPaise)}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => {
                if (canCheckout) {
                  router.push('/checkout');
                }
              }}
              disabled={!canCheckout}
              style={({ pressed }) => [
                styles.primaryBtn,
                !canCheckout && styles.primaryBtnDisabled,
                pressed && canCheckout && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canCheckout }}
              accessibilityLabel="Proceed to Checkout">
              <Text style={styles.primaryBtnText}>
                {canCheckout ? 'Proceed to Checkout' : 'Resolve Cart Issues to Checkout'}
              </Text>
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
    position: 'relative',
  },
  decorCircle: {
    position: 'absolute',
    top: -36,
    right: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(185, 245, 208, 0.25)',
  },
  topBar: {
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewBadge: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  previewBadgeText: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  clearTopBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: '#FEE2E2',
  },
  clearTopBtnText: {
    color: '#B91C1C',
    fontSize: 11.5,
    fontWeight: '700',
  },
  pageTitle: {
    paddingHorizontal: 20,
    color: ColorTokens.brand.textPrimary,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.6,
    marginBottom: 14,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: Radii.md,
    padding: 12,
    marginBottom: 12,
  },
  warningTextWrap: {
    flex: 1,
    gap: 2,
  },
  warningTitle: {
    color: '#991B1B',
    fontSize: 13.5,
    fontWeight: '800',
  },
  warningBody: {
    color: '#7F1D1D',
    fontSize: 12.5,
    lineHeight: 17.5,
    fontWeight: '500',
  },
  canteenCard: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  canteenCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  canteenIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  canteenTextWrap: {
    flex: 1,
  },
  canteenTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  canteenName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  closedBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  closedBadgeText: {
    color: '#991B1B',
    fontSize: 11,
    fontWeight: '800',
  },
  pickupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  pickupText: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  itemsList: {
    marginTop: 4,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  itemRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  itemMiddle: {
    flex: 1,
    gap: 2,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  itemTitleMuted: {
    color: ColorTokens.text.muted,
  },
  unavailableChip: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  unavailableChipText: {
    color: '#991B1B',
    fontSize: 10.5,
    fontWeight: '800',
  },
  unitHint: {
    color: ColorTokens.text.secondary,
    fontSize: 12,
    fontWeight: '500',
  },
  itemPrice: {
    color: ColorTokens.brand.primary,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  itemRight: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 68,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 10,
  },
  stepperBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.4,
  },
  stepperCount: {
    color: ColorTokens.brand.primary,
    fontSize: 15,
    fontWeight: '800',
    minWidth: 16,
    textAlign: 'center',
  },
  sessionBanner: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  sessionBannerText: {
    flex: 1,
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
  },
  bottomFooter: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: ColorTokens.brand.background,
    borderTopWidth: 1,
    borderTopColor: ColorTokens.surface.divider,
    gap: 12,
  },
  billBox: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 6,
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  billLabel: {
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  billValue: {
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  billDivider: {
    height: 1,
    backgroundColor: 'rgba(7, 59, 58, 0.14)',
    marginVertical: 2,
  },
  totalLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '800',
  },
  totalValue: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 19,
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
    backgroundColor: ColorTokens.text.muted,
    opacity: 0.72,
  },
  emptyCta: {
    paddingHorizontal: 28,
  },
  primaryBtnText: {
    color: '#FAF9F4',
    fontSize: 16.5,
    fontWeight: '800',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySubtitle: {
    color: ColorTokens.text.secondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  sessionNoticeEmpty: {
    color: ColorTokens.text.muted,
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 6,
  },
  pressed: {
    opacity: 0.85,
  },
});

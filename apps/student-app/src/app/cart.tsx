import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { FoodThumbnail } from '@/components/food-thumbnail';
import { ColorTokens, Radii } from '@/constants/theme';
import { formatRupeesFromPaise } from '@/data/sample-catalog';
import { useCart } from '@/state/cart-context';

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
  } = useCart();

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
            style={({ pressed }) => [styles.primaryBtn, styles.emptyCta, pressed && styles.pressed]}>
            <Text style={styles.primaryBtnText}>Continue shopping</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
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
                    <Text style={styles.canteenName}>{cartCanteen.name}</Text>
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
              {cartItems.map(({ item, quantity, lineTotalPaise }, idx) => (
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
                  />

                  <View style={styles.itemMiddle}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.unitHint}>
                      {formatRupeesFromPaise(item.pricePaise)} each
                    </Text>
                    <Text style={styles.itemPrice}>
                      {formatRupeesFromPaise(lineTotalPaise)}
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
                        hitSlop={6}
                        style={styles.stepperBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Increase ${item.name} quantity`}>
                        <AppIcon name="add" size={15} color={ColorTokens.brand.primary} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))}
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
                  {formatRupeesFromPaise(subtotalPaise)}
                </Text>
              </View>

              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Sample charges</Text>
                <Text style={styles.billValue}>
                  {formatRupeesFromPaise(chargesPaise)}
                </Text>
              </View>

              <View style={styles.billDivider} />

              <View style={styles.billRow}>
                <Text style={styles.totalLabel}>Final payable (sample)</Text>
                <Text style={styles.totalValue}>
                  {formatRupeesFromPaise(totalPaise)}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => router.push('/checkout')}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Proceed to checkout">
              <Text style={styles.primaryBtnText}>Proceed to Checkout</Text>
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
  canteenName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17,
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
  itemTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '700',
  },
  unitHint: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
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
  stepperCount: {
    color: ColorTokens.brand.primary,
    fontSize: 15,
    fontWeight: '800',
    minWidth: 16,
    textAlign: 'center',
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
  emptyCta: {
    paddingHorizontal: 28,
  },
  primaryBtnText: {
    color: '#FAF9F4',
    fontSize: 17,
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
  pressed: {
    opacity: 0.85,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 59, 58, 0.45)',
    justifyContent: 'center',
    padding: 22,
  },
  modalCard: {
    backgroundColor: ColorTokens.brand.background,
    borderRadius: Radii.lg,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 19,
    fontWeight: '800',
  },
  modalNotice: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    padding: 12,
  },
  modalNoticeText: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
  modalSummary: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 12,
    gap: 8,
  },
  modalCanteen: {
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  modalLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalLineText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14,
    fontWeight: '500',
  },
  modalLinePrice: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  modalDivider: {
    height: 1,
    backgroundColor: ColorTokens.surface.divider,
    marginVertical: 2,
  },
  modalTotalLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  modalTotalValue: {
    color: ColorTokens.brand.primary,
    fontSize: 16,
    fontWeight: '800',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  modalBtnFlex: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: Radii.md,
    alignItems: 'center',
  },
  secondaryModalBtn: {
    backgroundColor: ColorTokens.brand.primary,
  },
  secondaryModalBtnText: {
    color: '#FAF9F4',
    fontSize: 14,
    fontWeight: '700',
  },
  clearModalBtn: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
  },
  clearModalBtnText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
});

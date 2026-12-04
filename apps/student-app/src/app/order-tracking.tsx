import {
  ORDER_NEXT_STATUS,
  ORDER_STATUS_META,
  PROTOTYPE_ORDER_STATUSES,
} from '@quickbite/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Fonts, Radii } from '@/constants/theme';
import { formatRupeesFromPaise } from '@/data/sample-catalog';
import { useCart } from '@/state/cart-context';

export default function OrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const insets = useSafeAreaInsets();
  const { getOrderById, orders, advanceOrderSimulation } = useCart();

  const [simMessage, setSimMessage] = useState<string | null>(null);

  const order = (orderId ? getOrderById(orderId) : undefined) ?? orders[0];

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
          Sample orders exist in current session memory only.
        </Text>
        <Pressable
          onPress={() => router.replace('/(tabs)/orders')}
          style={({ pressed }) => [styles.primaryBtn, styles.emptyBtn, pressed && styles.pressed]}>
          <Text style={styles.primaryBtnText}>Back to Orders</Text>
        </Pressable>
      </View>
    );
  }

  const currentMeta = ORDER_STATUS_META[order.status];
  const nextStatus = ORDER_NEXT_STATUS[order.status];
  const nextMeta = nextStatus ? ORDER_STATUS_META[nextStatus] : null;
  const isReady = order.status === 'READY_FOR_PICKUP';
  const isCompleted = order.status === 'COMPLETED';

  const handleSimulateNext = () => {
    const res = advanceOrderSimulation(order.id);
    if (res.ok && res.nextStatus) {
      setSimMessage(
        `Simulated status updated to "${ORDER_STATUS_META[res.nextStatus].label}".`
      );
    } else if (res.reason) {
      setSimMessage(res.reason);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top + 8, 18) }]}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Go back">
          <AppIcon name="back" size={22} color={ColorTokens.brand.textPrimary} />
        </Pressable>

        <Text style={styles.topTitle}>Order Tracking</Text>

        <View style={styles.orderIdChip}>
          <Text style={styles.orderIdChipText}>{order.id}</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* Status & Prominent Pickup Token Card */}
        <View
          style={[
            styles.tokenCard,
            isReady && styles.tokenCardReady,
            isCompleted && styles.tokenCardCompleted,
          ]}>
          <View style={styles.tokenHeaderRow}>
            <Text
              style={[
                styles.tokenLabel,
                (isReady || isCompleted) && styles.tokenLabelInverse,
              ]}>
              {isReady
                ? 'READY AT PICKUP COUNTER'
                : isCompleted
                  ? 'ORDER COLLECTED'
                  : 'DIGITAL PICKUP TOKEN'}
            </Text>
            <View
              style={[
                styles.statusPill,
                (isReady || isCompleted) && styles.statusPillMint,
              ]}>
              <Text
                style={[
                  styles.statusPillText,
                  (isReady || isCompleted) && styles.statusPillTextDark,
                ]}>
                {currentMeta.label}
              </Text>
            </View>
          </View>

          <Text
            style={[
              styles.tokenValue,
              isReady && styles.tokenValueReady,
              isCompleted && styles.tokenValueCompleted,
            ]}>
            {order.pickupToken}
          </Text>

          <Text
            style={[
              styles.statusDescription,
              (isReady || isCompleted) && styles.statusDescriptionInverse,
            ]}>
            {currentMeta.description}
          </Text>

          {!isCompleted && (
            <View style={styles.canteenMetaPill}>
              <AppIcon name="clock" size={14} color={ColorTokens.brand.primary} />
              <Text style={styles.canteenMetaText}>
                {order.canteenName} • ~{order.estimatedPickupMinutes} min est. (sample)
              </Text>
            </View>
          )}

          {isCompleted && (
            <View style={styles.completedBanner}>
              <AppIcon name="checkCircle" size={18} color={ColorTokens.brand.primary} />
              <Text style={styles.completedBannerText}>
                Collected at {order.statusUpdatedAtLabel} • Enjoy your meal!
              </Text>
            </View>
          )}
        </View>

        {/* Visual Vertical Progress Timeline */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Order Progress</Text>
            <Text style={styles.updatedAtText}>
              Updated {order.statusUpdatedAtLabel}
            </Text>
          </View>

          <View style={styles.timeline}>
            {PROTOTYPE_ORDER_STATUSES.map((stage, idx) => {
              const stageMeta = ORDER_STATUS_META[stage];
              const isStageCompleted =
                stageMeta.stepIndex < currentMeta.stepIndex ||
                (isCompleted && stage === 'COMPLETED');
              const isStageCurrent =
                stageMeta.stepIndex === currentMeta.stepIndex && !isCompleted;
              const isLast = idx === PROTOTYPE_ORDER_STATUSES.length - 1;

              return (
                <View key={stage} style={styles.timelineRow}>
                  <View style={styles.timelineRail}>
                    <View
                      style={[
                        styles.stageDot,
                        isStageCompleted && styles.stageDotCompleted,
                        isStageCurrent && styles.stageDotCurrent,
                      ]}>
                      {isStageCompleted ? (
                        <Text style={styles.stageCheck}>✓</Text>
                      ) : isStageCurrent ? (
                        <View style={styles.stagePulseInner} />
                      ) : null}
                    </View>
                    {!isLast && (
                      <View
                        style={[
                          styles.stageLine,
                          isStageCompleted && styles.stageLineCompleted,
                        ]}
                      />
                    )}
                  </View>

                  <View style={styles.timelineContent}>
                    <View style={styles.stageTitleRow}>
                      <Text
                        style={[
                          styles.stageTitle,
                          (isStageCompleted || isStageCurrent) &&
                            styles.stageTitleActive,
                        ]}>
                        {stageMeta.label}
                      </Text>
                      {isStageCurrent && (
                        <View style={styles.currentTag}>
                          <Text style={styles.currentTagText}>Current</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.stageDesc}>{stageMeta.description}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Controlled Prototype Simulation Panel */}
        <View style={styles.simCard}>
          <View style={styles.simHeaderRow}>
            <View style={styles.simBadge}>
              <Text style={styles.simBadgeText}>PROTOTYPE SIMULATION</Text>
            </View>
            <Text style={styles.simSubLabel}>Student preview only</Text>
          </View>

          <Text style={styles.simHelp}>
            Advance this sample order manually to preview how tracking updates. Orders are not connected to the Business Dashboard or auto-completed.
          </Text>

          {nextMeta ? (
            <Pressable
              onPress={handleSimulateNext}
              style={({ pressed }) => [styles.simBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`Simulate next stage ${nextMeta.label}`}>
              <Text style={styles.simBtnText}>
                Simulate Next Stage: {nextMeta.label}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.simCompletedBox}>
              <Text style={styles.simCompletedText}>
                Order lifecycle complete — completed orders cannot progress further.
              </Text>
            </View>
          )}

          {simMessage ? (
            <Text style={styles.simFeedback}>{simMessage}</Text>
          ) : null}
        </View>

        {/* Order Details & Items */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Order Summary</Text>

          <View style={styles.metaGrid}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Canteen</Text>
              <Text style={styles.metaValue}>{order.canteenName}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Location</Text>
              <Text style={styles.metaValueSecondary} numberOfLines={1}>
                {order.campusLabel} • {order.canteenLocation}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Payment</Text>
              <Text style={styles.metaValue}>{order.paymentLabel}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Placed at</Text>
              <Text style={styles.metaValue}>{order.createdAtLabel}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          {order.items.map((item) => (
            <View key={item.menuItemId} style={styles.itemRow}>
              <Text style={styles.itemName}>
                {item.quantity} × {item.name}
              </Text>
              <Text style={styles.itemPrice}>
                {formatRupeesFromPaise(item.lineTotalPaise)}
              </Text>
            </View>
          ))}

          <View style={styles.divider} />

          <View style={styles.itemRow}>
            <Text style={styles.totalLabel}>Total paid / payable (sample)</Text>
            <Text style={styles.totalValue}>
              {formatRupeesFromPaise(order.totalPaise)}
            </Text>
          </View>
        </View>
      </ScrollView>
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
  orderIdChip: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  orderIdChipText: {
    color: ColorTokens.brand.primary,
    fontSize: 10.5,
    fontWeight: '700',
    fontFamily: Fonts.mono,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
    gap: 14,
  },
  tokenCard: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: ColorTokens.brand.accent,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  tokenCardReady: {
    backgroundColor: ColorTokens.brand.primary,
    borderColor: ColorTokens.brand.accent,
  },
  tokenCardCompleted: {
    backgroundColor: '#133C3A',
    borderColor: ColorTokens.brand.accent,
  },
  tokenHeaderRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tokenLabel: {
    color: ColorTokens.brand.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  tokenLabelInverse: {
    color: ColorTokens.brand.accent,
  },
  statusPill: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusPillMint: {
    backgroundColor: ColorTokens.brand.accent,
  },
  statusPillText: {
    color: ColorTokens.brand.accent,
    fontSize: 11,
    fontWeight: '800',
  },
  statusPillTextDark: {
    color: ColorTokens.brand.primary,
  },
  tokenValue: {
    color: ColorTokens.brand.primary,
    fontSize: 44,
    fontWeight: '800',
    fontFamily: Fonts.mono,
    letterSpacing: 2,
    marginTop: 2,
  },
  tokenValueReady: {
    color: ColorTokens.brand.accent,
    fontSize: 50,
  },
  tokenValueCompleted: {
    color: '#FAF9F4',
    fontSize: 40,
  },
  statusDescription: {
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  statusDescriptionInverse: {
    color: '#FAF9F4',
  },
  canteenMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    marginTop: 4,
  },
  canteenMetaText: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  completedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ColorTokens.brand.accent,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    marginTop: 4,
  },
  completedBannerText: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  sectionCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '800',
  },
  updatedAtText: {
    color: ColorTokens.text.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  timeline: {
    marginTop: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  timelineRail: {
    width: 24,
    alignItems: 'center',
  },
  stageDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: ColorTokens.surface.divider,
    backgroundColor: ColorTokens.brand.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageDotCompleted: {
    backgroundColor: ColorTokens.brand.primary,
    borderColor: ColorTokens.brand.primary,
  },
  stageDotCurrent: {
    borderColor: ColorTokens.brand.primary,
    backgroundColor: ColorTokens.brand.accent,
  },
  stageCheck: {
    color: '#FAF9F4',
    fontSize: 12,
    fontWeight: '800',
  },
  stagePulseInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: ColorTokens.brand.primary,
  },
  stageLine: {
    width: 2,
    flex: 1,
    minHeight: 22,
    backgroundColor: ColorTokens.surface.divider,
    marginVertical: 2,
  },
  stageLineCompleted: {
    backgroundColor: ColorTokens.brand.primary,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 14,
    gap: 2,
  },
  stageTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stageTitle: {
    color: ColorTokens.text.secondary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  stageTitleActive: {
    color: ColorTokens.brand.textPrimary,
    fontWeight: '800',
  },
  currentTag: {
    backgroundColor: ColorTokens.brand.accentSoft,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: Radii.pill,
  },
  currentTagText: {
    color: ColorTokens.brand.primary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  stageDesc: {
    color: ColorTokens.text.muted,
    fontSize: 12.5,
    lineHeight: 17,
  },
  simCard: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 14,
    gap: 8,
  },
  simHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  simBadge: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  simBadgeText: {
    color: ColorTokens.brand.accent,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  simSubLabel: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  simHelp: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  simBtn: {
    backgroundColor: ColorTokens.brand.primary,
    borderRadius: Radii.md,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 2,
  },
  simBtnText: {
    color: '#FAF9F4',
    fontSize: 14,
    fontWeight: '800',
  },
  simCompletedBox: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    padding: 10,
  },
  simCompletedText: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  simFeedback: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  metaGrid: {
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  metaLabel: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
  },
  metaValue: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  metaValueSecondary: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: ColorTokens.surface.divider,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itemName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    paddingRight: 8,
  },
  itemPrice: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  totalLabel: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  totalValue: {
    color: ColorTokens.brand.primary,
    fontSize: 17.5,
    fontWeight: '800',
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
  primaryBtn: {
    backgroundColor: ColorTokens.brand.primary,
    borderRadius: Radii.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  emptyBtn: {
    paddingHorizontal: 26,
    marginTop: 6,
  },
  primaryBtnText: {
    color: '#FAF9F4',
    fontSize: 15,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.85,
  },
});

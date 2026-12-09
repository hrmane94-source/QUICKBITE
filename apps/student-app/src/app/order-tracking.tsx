import {
  canCancelOrder,
  canRejectOrder,
  formatPaiseToInr,
  isTerminalOrderStatus,
  ORDER_NEXT_STATUS,
  ORDER_PROGRESS_STATUSES,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '@quickbite/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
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
import { startCashfreeNativeCheckout } from '@/services/cashfree-service';
import { useAuth } from '@/state/auth-context';
import { useCart } from '@/state/cart-context';

const STUDENT_CANCEL_REASON = 'Cancelled by student before preparation started';
const PROTOTYPE_REJECT_REASON = 'Rejected in prototype (item unavailable)';

export default function OrderTrackingScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();
  const {
    getOrderById,
    orders,
    isOrdersLoading,
    refreshOrders,
    startCashfreeCheckout,
    verifyCashfreePayment,
    syncPaymentStatus,
    advanceOrder,
    cancelOrder,
    simulateOrderRejection,
  } = useCart();

  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isPaymentBusy, setIsPaymentBusy] = useState(false);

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
        <Text style={styles.emptyTitle}>
          {isOrdersLoading ? 'Loading order...' : 'Order not found'}
        </Text>
        <Text style={styles.emptySub}>
          {isOrdersLoading
            ? 'Fetching the latest order status from QuickBite.'
            : 'We could not find this order in your account history.'}
        </Text>
        <Pressable
          onPress={() => router.replace('/(tabs)/orders')}
          style={({ pressed }) => [styles.primaryBtn, styles.emptyBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Back to Orders">
          <Text style={styles.primaryBtnText}>Back to Orders</Text>
        </Pressable>
      </View>
    );
  }

  const showDevSimulation = !order.isLiveOrder && !isAuthenticated && __DEV__;
  const currentMeta = ORDER_STATUS_META[order.status];
  const nextStatus = ORDER_NEXT_STATUS[order.status];
  const nextMeta = nextStatus ? ORDER_STATUS_META[nextStatus] : null;
  const isPaymentPending = order.status === 'PAYMENT_PENDING';
  const isReady = order.status === 'READY_FOR_PICKUP';
  const isCompleted = order.status === 'COMPLETED';
  const isCancelled = order.status === 'CANCELLED';
  const isRejected = order.status === 'REJECTED';
  const isCancelledOrRejected = isCancelled || isRejected;
  const isTerminal = isTerminalOrderStatus(order.status);
  const canStudentCancel = canCancelOrder(order.status);
  const canCanteenReject = canRejectOrder(order.status);
  const isPaid =
    order.paymentStatus === 'CAPTURED' ||
    order.paymentStatus === 'COLLECTED_AT_COUNTER';

  const paymentBadgeLabel =
    PAYMENT_STATUS_META[order.paymentStatus]?.shortLabel ??
    (order.paymentMethod === 'CASHFREE' || order.paymentMethod === 'RAZORPAY'
      ? 'Pending'
      : 'Pay at Counter');

  const handleRetryOnlinePayment = async () => {
    if (isPaymentBusy || !isPaymentPending) return;
    setIsPaymentBusy(true);
    setActionMessage(null);
    try {
      const created = await startCashfreeCheckout({
        retryOrderId: order.id,
        forceNewAttempt: order.paymentStatus === 'FAILED',
      });
      if (!created.ok) {
        setActionMessage(created.message);
        return;
      }
      if (created.alreadyCaptured) {
        await syncPaymentStatus(order.id);
        setActionMessage('Payment already verified and captured.');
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
        setActionMessage(checkout.message);
        return;
      }
      const verified = await verifyCashfreePayment({
        orderId: order.id,
        cfOrderId: checkout.cfOrderId || created.cf_order_id,
      });
      if (!verified.ok) {
        setActionMessage(verified.message);
      } else if (verified.captured) {
        setActionMessage('Payment verified! Order sent to kitchen queue.');
      } else {
        setActionMessage(verified.message ?? 'Payment authorized and awaiting capture.');
      }
    } finally {
      setIsPaymentBusy(false);
    }
  };

  const handleSyncPaymentStatus = async () => {
    if (isPaymentBusy) return;
    setIsPaymentBusy(true);
    setActionMessage(null);
    try {
      const res = await syncPaymentStatus(order.id);
      if (!res.ok) {
        setActionMessage(res.message);
      } else if (String(res.order.payment_status ?? '') === 'CAPTURED') {
        setActionMessage('Payment captured and verified! Order sent to kitchen queue.');
      } else {
        setActionMessage(`Current payment status: ${String(res.order.payment_status ?? order.paymentStatus)}`);
      }
    } finally {
      setIsPaymentBusy(false);
    }
  };

  const performCancel = async () => {
    if (isCancelling) return;
    setIsCancelling(true);
    setActionMessage(null);
    try {
      const res = await cancelOrder(order.id, STUDENT_CANCEL_REASON);
      if (res.ok) {
        setActionMessage(
          order.isLiveOrder
            ? 'Order cancelled.'
            : 'Order cancelled in developer preview.'
        );
      } else if (res.reason) {
        setActionMessage(res.reason);
      }
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCancelOrderPress = () => {
    if (!canStudentCancel || isCancelling) return;

    const confirmTitle = 'Cancel order?';
    const confirmMessage = order.isLiveOrder
      ? 'Are you sure you want to cancel this order? This cannot be undone once confirmed.'
      : 'Developer preview only — cancel this local order?';

    if (Platform.OS === 'web') {
      const confirmed =
        typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm(`${confirmTitle}\n\n${confirmMessage}`)
          : true;
      if (confirmed) {
        void performCancel();
      }
      return;
    }

    Alert.alert(confirmTitle, confirmMessage, [
      { text: 'Keep Order', style: 'cancel' },
      {
        text: 'Cancel Order',
        style: 'destructive',
        onPress: () => void performCancel(),
      },
    ]);
  };

  const handleAdvanceOrder = async () => {
    const res = await advanceOrder(order.id);
    if (res.ok && res.nextStatus) {
      setActionMessage(
        `Simulated status updated to "${ORDER_STATUS_META[res.nextStatus].label}".`
      );
    } else if (res.reason) {
      setActionMessage(res.reason);
    }
  };

  const handleSimulateReject = async () => {
    const res = await simulateOrderRejection(order.id, PROTOTYPE_REJECT_REASON);
    if (res.ok) {
      setActionMessage('Order marked as Rejected in developer preview.');
    } else if (res.reason) {
      setActionMessage(res.reason);
    }
  };

  const terminalReason = isCancelled
    ? order.cancellationReason
    : isRejected
      ? order.rejectionReason
      : undefined;

  return (
    <View style={[styles.screen, { paddingTop: Math.max(insets.top + 8, 18) }]}>
      <StatusBar style="dark" />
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
          <Text style={styles.orderIdChipText}>{order.orderNumber}</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        refreshControl={
          order.isLiveOrder ? (
            <RefreshControl
              refreshing={isOrdersLoading}
              onRefresh={() => void refreshOrders()}
              tintColor={ColorTokens.brand.primary}
            />
          ) : undefined
        }
        showsVerticalScrollIndicator={false}>
        {/* Status & Prominent Pickup Token Card */}
        <View
          style={[
            styles.tokenCard,
            isPaymentPending && styles.tokenCardPaymentPending,
            isReady && styles.tokenCardReady,
            isCompleted && styles.tokenCardCompleted,
            isCancelledOrRejected && styles.tokenCardClosed,
          ]}>
          <View style={styles.tokenHeaderRow}>
            <Text
              style={[
                styles.tokenLabel,
                isPaymentPending && styles.tokenLabelPending,
                (isReady || isCompleted) && styles.tokenLabelInverse,
                isCancelledOrRejected && styles.tokenLabelClosed,
              ]}>
              {isPaymentPending
                ? order.paymentStatus === 'FAILED'
                  ? 'PAYMENT FAILED • NOT SENT TO KITCHEN'
                  : 'PAYMENT VERIFICATION PENDING'
                : isReady
                  ? 'READY AT PICKUP COUNTER'
                  : isCompleted
                    ? 'ORDER COLLECTED'
                    : isCancelled
                      ? 'ORDER CANCELLED'
                      : isRejected
                        ? 'ORDER REJECTED'
                        : 'DIGITAL PICKUP TOKEN'}
            </Text>
            <View
              style={[
                styles.statusPill,
                isPaymentPending && styles.statusPillPending,
                (isReady || isCompleted) && styles.statusPillLightOnDark,
                isCancelledOrRejected && styles.statusPillClosed,
              ]}>
              <Text
                style={[
                  styles.statusPillText,
                  isPaymentPending && styles.statusPillTextPending,
                  (isReady || isCompleted) && styles.statusPillTextDark,
                  isCancelledOrRejected && styles.statusPillTextClosed,
                ]}>
                {currentMeta.label}
              </Text>
            </View>
          </View>

          <Text
            style={[
              styles.tokenValue,
              isPaymentPending && styles.tokenValuePending,
              isReady && styles.tokenValueReady,
              isCompleted && styles.tokenValueCompleted,
              isCancelledOrRejected && styles.tokenValueClosed,
            ]}>
            {isPaymentPending ? 'UNPAID' : order.pickupToken}
          </Text>

          <Text
            style={[
              styles.statusDescription,
              isPaymentPending && styles.tokenLabelPending,
              (isReady || isCompleted) && styles.statusDescriptionInverse,
              isCancelledOrRejected && styles.statusDescriptionClosed,
            ]}>
            {currentMeta.description}
          </Text>

          {!isTerminal && (
            <View style={styles.canteenMetaPill}>
              <AppIcon name="clock" size={14} color={ColorTokens.brand.primary} />
              <Text style={styles.canteenMetaText}>
                {order.canteenName} • ~{order.estimatedPickupMinutes} min est.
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

        {/* Dedicated Terminal Banner OR Payment Recovery Card OR 5-stage Stepper */}
        {isPaymentPending ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Online Payment Verification</Text>
            <Text style={styles.cancelHelpText}>
              Unpaid orders are held safely until Cashfree capture is verified. Complete payment below or check status if you already paid.
            </Text>
            <View style={styles.simActionsCol}>
              <Pressable
                onPress={() => void handleRetryOnlinePayment()}
                disabled={isPaymentBusy}
                style={({ pressed }) => [styles.simBtn, pressed && styles.pressed]}>
                {isPaymentBusy ? (
                  <ActivityIndicator size="small" color="#FAF9F4" />
                ) : (
                  <Text style={styles.simBtnText}>
                    {order.paymentStatus === 'FAILED'
                      ? `Retry Payment • ${formatPaiseToInr(order.totalPaise)}`
                      : `Complete Payment • ${formatPaiseToInr(order.totalPaise)}`}
                  </Text>
                )}
              </Pressable>
              <Pressable
                onPress={() => void handleSyncPaymentStatus()}
                disabled={isPaymentBusy}
                style={({ pressed }) => [styles.secondaryActionBtn, pressed && styles.pressed]}>
                <Text style={styles.secondaryActionBtnText}>
                  Check Payment Status
                </Text>
              </Pressable>
            </View>
          </View>
        ) : isCancelledOrRejected ? (
          <View style={styles.terminalBannerCard} accessibilityRole="alert">
            <View style={styles.terminalBannerHeader}>
              <View style={styles.terminalIconCircle}>
                <AppIcon name="error" size={20} color="#991B1B" />
              </View>
              <View style={styles.terminalHeaderText}>
                <Text style={styles.terminalBannerTitle}>
                  {currentMeta.label}
                </Text>
                <Text style={styles.terminalBannerTimestamp}>
                  Updated {order.statusUpdatedAtLabel}
                </Text>
              </View>
            </View>

            <Text style={styles.terminalBannerDesc}>
              {currentMeta.description}
            </Text>

            {terminalReason ? (
              <View style={styles.terminalReasonBox}>
                <Text style={styles.terminalReasonLabel}>Reason</Text>
                <Text style={styles.terminalReasonText}>{terminalReason}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Order Progress</Text>
              <View style={styles.progressRightRow}>
                <Text style={styles.updatedAtText}>
                  Updated {order.statusUpdatedAtLabel}
                </Text>
                {order.isLiveOrder ? (
                  <Pressable
                    onPress={() => void refreshOrders()}
                    disabled={isOrdersLoading}
                    style={({ pressed }) => [
                      styles.refreshBtn,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Refresh live order status">
                    {isOrdersLoading ? (
                      <ActivityIndicator
                        size="small"
                        color={ColorTokens.brand.primary}
                      />
                    ) : (
                      <Text style={styles.refreshBtnText}>Refresh</Text>
                    )}
                  </Pressable>
                ) : null}
              </View>
            </View>

            <View style={styles.timeline}>
              {ORDER_PROGRESS_STATUSES.map((stage, idx) => {
                const stageMeta = ORDER_STATUS_META[stage];
                const isStageCompleted =
                  stageMeta.stepIndex < currentMeta.stepIndex ||
                  (isCompleted && stage === 'COMPLETED');
                const isStageCurrent =
                  stageMeta.stepIndex === currentMeta.stepIndex && !isCompleted;
                const isLast = idx === ORDER_PROGRESS_STATUSES.length - 1;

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
        )}

        {/* Student Cancel Order Section */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Order Controls</Text>
            <Text style={styles.updatedAtText}>
              {order.isLiveOrder ? 'Live Realtime Sync' : 'Dev Preview'}
            </Text>
          </View>

          {canStudentCancel ? (
            <>
              <Text style={styles.cancelHelpText}>
                You may cancel this order while it is still awaiting acceptance or before kitchen preparation starts.
              </Text>
              <Pressable
                onPress={handleCancelOrderPress}
                disabled={isCancelling}
                style={({ pressed }) => [
                  styles.cancelBtn,
                  isCancelling && styles.cancelBtnDisabled,
                  pressed && !isCancelling && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Cancel Order">
                {isCancelling ? (
                  <ActivityIndicator size="small" color="#991B1B" />
                ) : (
                  <Text style={styles.cancelBtnText}>Cancel Order</Text>
                )}
              </Pressable>
            </>
          ) : !isTerminal ? (
            <View style={styles.lockedNoticeBox}>
              <AppIcon name="lock" size={16} color={ColorTokens.text.secondary} />
              <Text style={styles.lockedNoticeText}>
                Cannot cancel once kitchen preparation has started
              </Text>
            </View>
          ) : (
            <View style={styles.lockedNoticeBox}>
              <AppIcon name="lock" size={16} color={ColorTokens.text.secondary} />
              <Text style={styles.lockedNoticeText}>
                Terminal State Reached — cancellation and lifecycle changes are locked.
              </Text>
            </View>
          )}

          {actionMessage ? (
            <Text style={styles.simFeedback}>{actionMessage}</Text>
          ) : null}
        </View>

        {/* Prototype Lifecycle Simulation Section — strictly gated to unauthenticated __DEV__ preview */}
        {showDevSimulation ? (
          <View style={styles.simCard}>
            <View style={styles.simHeaderRow}>
              <View style={styles.simBadge}>
                <Text style={styles.simBadgeText}>DEV PREVIEW SIMULATION</Text>
              </View>
              <Text style={styles.simSubLabel}>Offline __DEV__ only</Text>
            </View>

            <Text style={styles.simHelp}>
              Offline developer preview — order stages are simulated locally.
            </Text>

            {!isTerminal && nextMeta ? (
              <View style={styles.simActionsCol}>
                <Pressable
                  onPress={() => void handleAdvanceOrder()}
                  style={({ pressed }) => [styles.simBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Advance to ${nextMeta.label}`}>
                  <Text style={styles.simBtnText}>
                    Advance to {nextMeta.label}
                  </Text>
                </Pressable>

                {canCanteenReject && (
                  <Pressable
                    onPress={() => void handleSimulateReject()}
                    style={({ pressed }) => [
                      styles.rejectSimBtn,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Simulate Canteen Rejection">
                    <Text style={styles.rejectSimBtnText}>
                      Simulate Canteen Rejection
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View style={styles.simCompletedBox}>
                <Text style={styles.simCompletedText}>
                  Terminal State Reached ({currentMeta.label}) — all progression and cancellation controls are locked.
                </Text>
              </View>
            )}
          </View>
        ) : null}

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
              <Text style={styles.metaLabel}>Payment Method</Text>
              <Text style={styles.metaValue}>
                {order.paymentMethod === 'CASHFREE'
                  ? 'Cashfree Online'
                  : order.paymentMethod === 'RAZORPAY'
                    ? 'Razorpay Online'
                    : 'Pay at Counter'}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Payment Status</Text>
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
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Cashfree Payment ID</Text>
                <Text style={styles.orderIdChipText}>{order.activeCfPaymentId}</Text>
              </View>
            ) : order.activeCfOrderId ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Cashfree Order Ref</Text>
                <Text style={styles.orderIdChipText}>{order.activeCfOrderId}</Text>
              </View>
            ) : order.activeRazorpayPaymentId ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Razorpay Payment ID</Text>
                <Text style={styles.orderIdChipText}>{order.activeRazorpayPaymentId}</Text>
              </View>
            ) : order.activeRazorpayOrderId ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Razorpay Order Ref</Text>
                <Text style={styles.orderIdChipText}>{order.activeRazorpayOrderId}</Text>
              </View>
            ) : null}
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
                {formatPaiseToInr(item.lineTotalPaise)}
              </Text>
            </View>
          ))}

          <View style={styles.divider} />

          <View style={styles.itemRow}>
            <Text style={styles.totalLabel}>
              {order.paymentStatus === 'CAPTURED'
                ? 'Total paid online'
                : order.paymentStatus === 'COLLECTED_AT_COUNTER'
                  ? 'Total paid at counter'
                  : order.paymentStatus === 'REFUNDED'
                    ? 'Total refunded'
                    : 'Order total'}
            </Text>
            <Text style={styles.totalValue}>
              {formatPaiseToInr(order.totalPaise)}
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
    borderColor: ColorTokens.brand.accentBorder,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  tokenCardPaymentPending: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  tokenCardReady: {
    backgroundColor: ColorTokens.brand.primary,
    borderColor: ColorTokens.brand.primaryDark,
  },
  tokenCardCompleted: {
    backgroundColor: '#1E1B1A',
    borderColor: ColorTokens.brand.primary,
  },
  tokenCardClosed: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  tokenHeaderRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tokenLabel: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  tokenLabelPending: {
    color: '#92400E',
  },
  tokenLabelInverse: {
    color: 'rgba(250, 249, 244, 0.92)',
  },
  tokenLabelClosed: {
    color: '#991B1B',
  },
  statusPill: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusPillPending: {
    backgroundColor: '#B45309',
  },
  statusPillLightOnDark: {
    backgroundColor: '#FAF9F4',
  },
  statusPillClosed: {
    backgroundColor: '#991B1B',
  },
  statusPillText: {
    color: '#FAF9F4',
    fontSize: 11,
    fontWeight: '800',
  },
  statusPillTextPending: {
    color: '#FFFFFF',
  },
  statusPillTextDark: {
    color: ColorTokens.brand.primaryDark,
  },
  statusPillTextClosed: {
    color: '#FAF9F4',
  },
  tokenValue: {
    color: ColorTokens.brand.primary,
    fontSize: 44,
    fontWeight: '800',
    fontFamily: Fonts.mono,
    letterSpacing: 2,
    marginTop: 2,
  },
  tokenValuePending: {
    color: '#92400E',
    fontSize: 34,
  },
  tokenValueReady: {
    color: '#FAF9F4',
    fontSize: 50,
  },
  tokenValueCompleted: {
    color: '#FAF9F4',
    fontSize: 40,
  },
  tokenValueClosed: {
    color: '#7F1D1D',
    fontSize: 36,
    textDecorationLine: 'line-through',
  },
  statusDescription: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  statusDescriptionInverse: {
    color: '#FAF9F4',
  },
  statusDescriptionClosed: {
    color: '#991B1B',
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
  terminalBannerCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    padding: 16,
    gap: 10,
  },
  terminalBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  terminalIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  terminalHeaderText: {
    flex: 1,
  },
  terminalBannerTitle: {
    color: '#991B1B',
    fontSize: 17,
    fontWeight: '800',
  },
  terminalBannerTimestamp: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '600',
  },
  terminalBannerDesc: {
    color: '#7F1D1D',
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  terminalReasonBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 10,
    gap: 2,
  },
  terminalReasonLabel: {
    color: '#991B1B',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  terminalReasonText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13,
    fontWeight: '600',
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
  progressRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refreshBtn: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  refreshBtnText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 11.5,
    fontWeight: '700',
  },
  cancelBtnDisabled: {
    opacity: 0.6,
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
    backgroundColor: ColorTokens.brand.accentSoft,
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
  cancelHelpText: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  cancelBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: Radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: '#991B1B',
    fontSize: 14.5,
    fontWeight: '800',
  },
  lockedNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.md,
    padding: 11,
  },
  lockedNoticeText: {
    flex: 1,
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17.5,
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
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  simBadge: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  simBadgeText: {
    color: '#FAF9F4',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  secondaryActionBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    borderRadius: Radii.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryActionBtnText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  simSubLabel: {
    color: ColorTokens.text.secondary,
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  simHelp: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  simActionsCol: {
    gap: 8,
    marginTop: 2,
  },
  simBtn: {
    backgroundColor: ColorTokens.brand.primary,
    borderRadius: Radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  simBtnText: {
    color: '#FAF9F4',
    fontSize: 14,
    fontWeight: '800',
  },
  rejectSimBtn: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: Radii.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  rejectSimBtnText: {
    color: '#991B1B',
    fontSize: 13.5,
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

import {
  canStaffAdvanceOrder,
  formatPaiseToInr,
  ORDER_NEXT_ACTION_LABEL,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  type ServerPaymentStatus,
} from '@quickbite/shared';
import { type FormEvent, useState } from 'react';

import type { DashboardOrder } from '../state/use-dashboard-orders';

interface OrderCardProps {
  order: DashboardOrder;
  isBusy: boolean;
  onAdvance: (
    orderId: string,
    options?: { markPaymentCollected?: boolean }
  ) => Promise<boolean>;
  onReject: (orderId: string, reason: string) => Promise<boolean>;
  onCollectPayment: (orderId: string) => Promise<boolean>;
}

const REJECT_PRESETS = [
  'Item sold out at counter',
  'Kitchen closing shortly',
  'High counter rush — unable to fulfil',
] as const;

function getPaymentBadgeLabel(
  paymentMethod: string,
  paymentStatus: ServerPaymentStatus
): string {
  switch (paymentStatus) {
    case 'CAPTURED':
      return 'Paid Online';
    case 'REFUNDED':
      return 'Refunded';
    case 'FAILED':
      return 'Payment Failed';
    case 'AUTHORIZED':
      return 'Authorized';
    case 'COLLECTED_AT_COUNTER':
      return 'Paid at Counter';
    case 'CANCELLED':
      return 'Payment Cancelled';
    case 'PENDING':
      return paymentMethod === 'PAY_AT_COUNTER'
        ? 'Pay at Counter'
        : 'Payment Pending';
  }
}

export function OrderCard({
  order,
  isBusy,
  onAdvance,
  onReject,
  onCollectPayment,
}: OrderCardProps) {
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const statusMeta = ORDER_STATUS_META[order.status];
  const nextActionLabel = ORDER_NEXT_ACTION_LABEL[order.status];
  const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus];
  const isTerminal = statusMeta.isTerminal;
  const isReady = order.status === 'READY_FOR_PICKUP';
  const isCompleted = order.status === 'COMPLETED';
  const isCancelledOrRejected =
    order.status === 'CANCELLED' || order.status === 'REJECTED';
  const isCashfreeOrder = order.paymentMethod === 'CASHFREE';
  const isRazorpayOrder = order.paymentMethod === 'RAZORPAY';
  const isOnlineOrder = isCashfreeOrder || isRazorpayOrder;
  const activeGatewayPaymentId =
    order.activeCfPaymentId ?? order.activeRazorpayPaymentId;
  const activeGatewayOrderId =
    order.activeCfOrderId ?? order.activeRazorpayOrderId;
  const isCounterOrder = order.paymentMethod === 'PAY_AT_COUNTER';
  const isCounterPaymentPending =
    isCounterOrder && order.paymentStatus === 'PENDING';
  const advanceGuard = canStaffAdvanceOrder(
    order.status,
    order.paymentMethod,
    order.paymentStatus
  );

  const handleConfirmReject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError('A rejection reason is required.');
      return;
    }
    setRejectError(null);
    const ok = await onReject(order.id, trimmed);
    if (ok) {
      setIsRejecting(false);
      setRejectReason('');
    }
  };

  const renderPrimaryActionLabel = () => {
    if (isBusy) return 'Updating...';
    if (isReady && isCounterPaymentPending) return 'Complete & Collect Cash';
    return nextActionLabel ?? '';
  };

  const renderTerminalLabel = () => {
    if (order.status === 'COMPLETED') {
      if (order.paymentStatus === 'CAPTURED') {
        return 'Completed • Paid Online';
      }
      if (order.paymentStatus === 'COLLECTED_AT_COUNTER') {
        return 'Completed • Paid at Counter';
      }
      if (order.paymentStatus === 'REFUNDED') {
        return 'Completed • Refunded';
      }
      return 'Completed • Payment Pending';
    }
    if (order.status === 'REJECTED') {
      return order.paymentStatus === 'REFUNDED'
        ? 'Rejected • Refunded'
        : 'Rejected • Terminal';
    }
    return order.paymentStatus === 'REFUNDED'
      ? 'Cancelled • Refunded'
      : 'Cancelled • Terminal';
  };

  const reasonText =
    order.status === 'REJECTED'
      ? order.rejectionReason
      : order.status === 'CANCELLED'
        ? order.cancellationReason
        : null;

  return (
    <article
      className={`order-card ${isReady ? 'order-card--ready' : ''} ${
        isCompleted ? 'order-card--completed' : ''
      } ${isCancelledOrRejected ? 'order-card--terminated' : ''}`}
      data-testid={`order-card-${order.pickupToken}`}>
      <div className="order-card__header">
        <div className="order-card__token-group">
          <span className="token-pill">
            <span className="token-pill__label">TOKEN</span>
            <span className="token-pill__code">{order.pickupToken}</span>
          </span>
          <div className="order-card__identity">
            <div className="order-card__customer">
              {order.customerDisplayName}
            </div>
            <div className="order-card__id">{order.orderNumber}</div>
            <div className="order-card__meta">{order.createdAtLabel}</div>
          </div>
        </div>

        <div className="order-card__badges">
          <span
            className={`status-badge status-badge--${order.status.toLowerCase()}`}>
            {statusMeta.label}
          </span>
          <div className="order-card__payment-badges">
            <span
              className={`payment-method-chip ${
                isOnlineOrder
                  ? 'payment-method-chip--online'
                  : 'payment-method-chip--counter'
              }`}>
              {isCashfreeOrder
                ? 'Online (Cashfree)'
                : isRazorpayOrder
                  ? 'Online (Razorpay)'
                  : 'Pay at Counter'}
            </span>
            <span
              className={`payment-badge payment-badge--${order.paymentStatus.toLowerCase()}`}
              title={paymentMeta.label}>
              {getPaymentBadgeLabel(order.paymentMethod, order.paymentStatus)}
            </span>
          </div>
        </div>
      </div>

      {(activeGatewayPaymentId || activeGatewayOrderId) && (
        <div className="order-card__payment-ref">
          {activeGatewayPaymentId && (
            <span className="order-card__ref-item">
              Pay ID: <code>{activeGatewayPaymentId}</code>
            </span>
          )}
          {activeGatewayOrderId && (
            <span className="order-card__ref-item">
              {isCashfreeOrder ? 'CF Order' : 'RZP Order'}:{' '}
              <code>{activeGatewayOrderId}</code>
            </span>
          )}
        </div>
      )}

      <ul className="order-card__items">
        {order.items.map((item) => (
          <li key={item.id} className="order-card__item-row">
            <span className="order-card__item-name">
              <span
                className={`veg-dot ${
                  item.isVeg ? 'veg-dot--veg' : 'veg-dot--nonveg'
                }`}
                title={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
              />
              <strong>{item.quantity} ×</strong> {item.itemName}
            </span>
            <span className="order-card__item-price">
              {formatPaiseToInr(item.lineTotalPaise)}
            </span>
          </li>
        ))}
      </ul>

      {!isTerminal && !advanceGuard.ok && advanceGuard.reason && (
        <div className="order-card__guard-alert" role="alert">
          <strong>Preparation Locked:</strong> {advanceGuard.reason}
        </div>
      )}

      {reasonText && (
        <div className="order-card__reason-box" role="note">
          <strong>
            {order.status === 'REJECTED'
              ? 'Rejection Reason:'
              : 'Cancellation Reason:'}
          </strong>{' '}
          <span>{reasonText}</span>
        </div>
      )}

      {isRejecting && order.status === 'PLACED' && (
        <form className="reject-box" onSubmit={handleConfirmReject}>
          <label
            className="reject-box__label"
            htmlFor={`reject-reason-${order.id}`}>
            Reason for rejecting {order.pickupToken} (required)
          </label>
          <div className="reject-box__presets">
            {REJECT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="reject-preset-chip"
                disabled={isBusy}
                onClick={() => {
                  setRejectReason(preset);
                  setRejectError(null);
                }}>
                {preset}
              </button>
            ))}
          </div>
          <input
            id={`reject-reason-${order.id}`}
            type="text"
            className="reject-box__input"
            placeholder="Type reason shown to student..."
            value={rejectReason}
            onChange={(event) => {
              setRejectReason(event.target.value);
              if (rejectError) setRejectError(null);
            }}
            disabled={isBusy}
            maxLength={200}
            required
          />
          {rejectError && <p className="reject-box__error">{rejectError}</p>}
          <div className="reject-box__actions">
            <button
              type="button"
              className="secondary-btn"
              disabled={isBusy}
              onClick={() => {
                setIsRejecting(false);
                setRejectReason('');
                setRejectError(null);
              }}>
              Cancel
            </button>
            <button
              type="submit"
              className="danger-btn"
              disabled={isBusy || !rejectReason.trim()}>
              {isBusy ? 'Rejecting...' : 'Confirm Reject'}
            </button>
          </div>
        </form>
      )}

      <div className="order-card__footer">
        <div className="order-card__total">
          <span className="order-card__total-label">
            Total • {paymentMeta.label}
          </span>
          <strong className="order-card__total-value">
            {formatPaiseToInr(order.totalPaise)}
          </strong>
        </div>

        <div className="order-card__actions">
          {!isTerminal && !isRejecting && (
            <>
              {order.status === 'PLACED' && (
                <button
                  type="button"
                  className="danger-outline-btn"
                  disabled={isBusy}
                  onClick={() => setIsRejecting(true)}>
                  Reject Order
                </button>
              )}

              {order.status !== 'PLACED' && isCounterPaymentPending && (
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={isBusy}
                  onClick={() => void onCollectPayment(order.id)}>
                  Collect Payment
                </button>
              )}

              {nextActionLabel && (
                <button
                  type="button"
                  className="action-btn"
                  disabled={isBusy || !advanceGuard.ok}
                  title={!advanceGuard.ok ? advanceGuard.reason : undefined}
                  onClick={() =>
                    void onAdvance(order.id, {
                      markPaymentCollected: isReady && isCounterPaymentPending,
                    })
                  }>
                  {renderPrimaryActionLabel()}
                </button>
              )}
            </>
          )}

          {isTerminal && (
            <span className="completed-tag">{renderTerminalLabel()}</span>
          )}
        </div>
      </div>
    </article>
  );
}

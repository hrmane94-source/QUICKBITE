import {
  formatPaiseToInr,
  ORDER_NEXT_ACTION_LABEL,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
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
  const isPaymentPending = order.paymentStatus === 'PENDING';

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
    if (isReady && isPaymentPending) return 'Complete & Collect Cash';
    return nextActionLabel ?? '';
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
          <span
            className={`payment-badge payment-badge--${order.paymentStatus.toLowerCase()}`}>
            {order.paymentStatus === 'COLLECTED_AT_COUNTER'
              ? 'Paid at Counter'
              : order.paymentStatus === 'CANCELLED'
                ? 'Payment Cancelled'
                : 'Pay at Counter'}
          </span>
        </div>
      </div>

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

              {order.status !== 'PLACED' && isPaymentPending && (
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
                  disabled={isBusy}
                  onClick={() =>
                    void onAdvance(order.id, {
                      markPaymentCollected: isReady && isPaymentPending,
                    })
                  }>
                  {renderPrimaryActionLabel()}
                </button>
              )}
            </>
          )}

          {isTerminal && (
            <span className="completed-tag">
              {order.status === 'COMPLETED'
                ? order.paymentStatus === 'COLLECTED_AT_COUNTER'
                  ? 'Completed • Paid at Counter'
                  : 'Completed • Payment Pending'
                : order.status === 'REJECTED'
                  ? 'Rejected • Terminal'
                  : 'Cancelled • Terminal'}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

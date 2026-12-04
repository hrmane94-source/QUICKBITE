import {
  formatPaiseToInr,
  ORDER_NEXT_ACTION_LABEL,
  ORDER_STATUS_META,
} from '@quickbite/shared';

import type { DashboardOrder } from '../data/sample-orders';

interface OrderCardProps {
  order: DashboardOrder;
  onAdvance: (orderId: string) => void;
}

export function OrderCard({ order, onAdvance }: OrderCardProps) {
  const statusMeta = ORDER_STATUS_META[order.status];
  const nextActionLabel = ORDER_NEXT_ACTION_LABEL[order.status];
  const isCompleted = order.status === 'COMPLETED';
  const isReady = order.status === 'READY_FOR_PICKUP';

  return (
    <article
      className={`order-card ${isReady ? 'order-card--ready' : ''} ${
        isCompleted ? 'order-card--completed' : ''
      }`}
      data-testid={`order-card-${order.pickupToken}`}>
      <div className="order-card__header">
        <div className="order-card__token-group">
          <span className="token-pill">
            <span className="token-pill__label">TOKEN</span>
            <span className="token-pill__code">{order.pickupToken}</span>
          </span>
          <div>
            <div className="order-card__id">{order.id}</div>
            <div className="order-card__meta">
              {order.createdAtLabel} • {order.paymentMethodLabel}
            </div>
          </div>
        </div>

        <span className={`status-badge status-badge--${order.status.toLowerCase()}`}>
          {statusMeta.label}
        </span>
      </div>

      <ul className="order-card__items">
        {order.items.map((item) => (
          <li key={item.id} className="order-card__item-row">
            <span className="order-card__item-name">
              <strong>{item.quantity} ×</strong> {item.name}
            </span>
            <span className="order-card__item-price">
              {formatPaiseToInr(item.lineTotalPaise)}
            </span>
          </li>
        ))}
      </ul>

      <div className="order-card__footer">
        <div className="order-card__total">
          <span className="order-card__total-label">Total</span>
          <strong className="order-card__total-value">
            {formatPaiseToInr(order.totalPaise)}
          </strong>
        </div>

        {nextActionLabel ? (
          <button
            type="button"
            className="action-btn"
            onClick={() => onAdvance(order.id)}>
            {nextActionLabel}
          </button>
        ) : (
          <span className="completed-tag">Collected • No further actions</span>
        )}
      </div>
    </article>
  );
}

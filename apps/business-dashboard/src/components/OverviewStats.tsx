import { formatPaiseToInr } from '@quickbite/shared';

import type { OrderDashboardCounts } from '../state/use-dashboard-orders';

interface OverviewStatsProps {
  counts: OrderDashboardCounts;
}

export function OverviewStats({ counts }: OverviewStatsProps) {
  const queueStats = [
    {
      key: 'today',
      label: "Today's Orders",
      value: String(counts.today),
      hint: `${counts.total} total loaded`,
      tone: 'neutral',
    },
    {
      key: 'placed',
      label: 'New (Placed)',
      value: String(counts.placed),
      hint: 'Awaiting acceptance',
      tone: 'coral',
    },
    {
      key: 'preparing',
      label: 'Preparing',
      value: String(counts.preparing),
      hint: 'Accepted + in kitchen',
      tone: 'amber',
    },
    {
      key: 'ready',
      label: 'Ready for Pickup',
      value: String(counts.ready),
      hint: 'At pickup counter',
      tone: 'success',
    },
    {
      key: 'completed',
      label: 'Completed',
      value: String(counts.completed),
      hint: `${counts.cancelledRejected} cancelled/rejected`,
      tone: 'brand',
    },
  ] as const;

  return (
    <section className="overview-section" aria-label="Order Overview">
      <div className="stats-grid">
        {queueStats.map((stat) => (
          <div key={stat.key} className={`stat-card stat-card--${stat.tone}`}>
            <span className="stat-label">{stat.label}</span>
            <strong className="stat-value" data-testid={`stat-${stat.key}`}>
              {stat.value}
            </strong>
            <span className="stat-hint">{stat.hint}</span>
          </div>
        ))}
      </div>

      <div className="revenue-strip" aria-label="Revenue & Payment Summary">
        <div className="revenue-card revenue-card--online">
          <div>
            <span className="revenue-card__label">
              Online Revenue (Verified)
            </span>
            <p className="revenue-card__sub">
              Captured Razorpay online payments
            </p>
          </div>
          <strong
            className="revenue-card__amount"
            data-testid="stat-online-revenue">
            {formatPaiseToInr(counts.onlineRevenuePaise)}
          </strong>
        </div>

        <div className="revenue-card revenue-card--collected">
          <div>
            <span className="revenue-card__label">
              Counter Collected (Historical)
            </span>
            <p className="revenue-card__sub">
              Orders settled with Pay at Counter
            </p>
          </div>
          <strong
            className="revenue-card__amount"
            data-testid="stat-collected-revenue">
            {formatPaiseToInr(counts.collectedCounterRevenuePaise)}
          </strong>
        </div>

        <div className="revenue-card revenue-card--pending">
          <div>
            <span className="revenue-card__label">
              Pending Counter Collection
            </span>
            <p className="revenue-card__sub">
              Counter orders awaiting cash settlement
            </p>
          </div>
          <strong
            className="revenue-card__amount"
            data-testid="stat-pending-collection">
            {formatPaiseToInr(counts.pendingCollectionPaise)}
          </strong>
        </div>

        <div className="revenue-card revenue-card--refunded">
          <div>
            <span className="revenue-card__label">Refunded Online</span>
            <p className="revenue-card__sub">
              Cancelled or rejected Razorpay refunds
            </p>
          </div>
          <strong
            className="revenue-card__amount"
            data-testid="stat-refunded-revenue">
            {formatPaiseToInr(counts.refundedPaise)}
          </strong>
        </div>
      </div>
    </section>
  );
}

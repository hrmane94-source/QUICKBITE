interface OverviewStatsProps {
  counts: {
    total: number;
    confirmed: number;
    preparing: number;
    ready: number;
    completed: number;
  };
}

export function OverviewStats({ counts }: OverviewStatsProps) {
  const stats = [
    {
      key: 'total',
      label: 'Total Sample Orders',
      value: counts.total,
      tone: 'neutral',
    },
    {
      key: 'confirmed',
      label: 'New / Confirmed',
      value: counts.confirmed,
      tone: 'coral',
    },
    {
      key: 'preparing',
      label: 'Accepted & Preparing',
      value: counts.preparing,
      tone: 'amber',
    },
    {
      key: 'ready',
      label: 'Ready for Pickup',
      value: counts.ready,
      tone: 'mint',
    },
    {
      key: 'completed',
      label: 'Completed',
      value: counts.completed,
      tone: 'teal',
    },
  ] as const;

  return (
    <section className="stats-grid" aria-label="Order Overview">
      {stats.map((stat) => (
        <div key={stat.key} className={`stat-card stat-card--${stat.tone}`}>
          <span className="stat-label">{stat.label}</span>
          <strong className="stat-value" data-testid={`stat-${stat.key}`}>
            {stat.value}
          </strong>
        </div>
      ))}
    </section>
  );
}

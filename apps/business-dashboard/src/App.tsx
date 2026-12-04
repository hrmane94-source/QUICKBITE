import { useMemo, useState } from 'react';

import { OrderCard } from './components/OrderCard';
import { OverviewStats } from './components/OverviewStats';
import {
  matchesFilterTab,
  type OrderFilterTab,
  useDashboardOrders,
} from './state/use-dashboard-orders';

const FILTER_TABS: Array<{ id: OrderFilterTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'NEW', label: 'New' },
  { id: 'PREPARING', label: 'Preparing' },
  { id: 'READY', label: 'Ready' },
  { id: 'COMPLETED', label: 'Completed' },
];

export function App() {
  const {
    orders,
    counts,
    feedback,
    advanceOrder,
    clearFeedback,
    resetSampleOrders,
  } = useDashboardOrders();

  const [activeTab, setActiveTab] = useState<OrderFilterTab>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const tabCounts: Record<OrderFilterTab, number> = {
    ALL: counts.total,
    NEW: counts.confirmed,
    PREPARING: counts.preparing,
    READY: counts.ready,
    COMPLETED: counts.completed,
  };

  const filteredOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return orders.filter((order) => {
      if (!matchesFilterTab(order.status, activeTab)) return false;
      if (!query) return true;
      return (
        order.pickupToken.toLowerCase().includes(query) ||
        order.id.toLowerCase().includes(query) ||
        order.items.some((item) => item.name.toLowerCase().includes(query))
      );
    });
  }, [orders, activeTab, searchTerm]);

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div>
          <div className="sidebar__brand">
            <span className="sidebar__wordmark">QuickBite</span>
            <span className="sidebar__underline" />
            <span className="sidebar__role">Kitchen Portal</span>
          </div>

          <div className="sidebar__canteen-box">
            <div className="sidebar__canteen-label">Active Outlet (Sample)</div>
            <div className="sidebar__canteen-name">Canteen Corner</div>
            <div className="sidebar__canteen-loc">
              North Campus • North Gate Courtyard
            </div>
          </div>

          <nav className="sidebar__nav" aria-label="Dashboard Navigation">
            <div className="sidebar__nav-item">
              <span>Order Management</span>
              <span className="sidebar__nav-count">{counts.total}</span>
            </div>
          </nav>
        </div>

        <div className="sidebar__notice">
          <strong>Frontend Prototype Mode</strong>
          Sample dashboard orders only. Updating a status changes local
          dashboard state and does not sync to the Student App until backend
          integration.
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1 className="topbar__title">Canteen Order Queue</h1>
            <p className="topbar__subtitle">
              Accept incoming sample orders, track kitchen progress, and mark
              tokens ready for pickup.
            </p>
          </div>

          <div className="topbar__actions">
            <span className="sample-badge">Sample Data • Local State</span>
            <button
              type="button"
              className="reset-btn"
              onClick={resetSampleOrders}>
              Reset Sample Orders
            </button>
          </div>
        </header>

        {feedback && (
          <div
            className={`feedback-banner feedback-banner--${feedback.kind}`}
            role="status">
            <span>{feedback.message}</span>
            <button
              type="button"
              className="feedback-banner__close"
              onClick={clearFeedback}
              aria-label="Dismiss notification">
              ×
            </button>
          </div>
        )}

        <OverviewStats counts={counts} />

        <div className="controls-row">
          <div className="filter-tabs" role="tablist" aria-label="Order Status Filter">
            {FILTER_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`filter-tab ${isActive ? 'filter-tab--active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}>
                  <span>{tab.label}</span>
                  <span className="filter-tab__count">{tabCounts[tab.id]}</span>
                </button>
              );
            })}
          </div>

          <div className="search-input-wrap">
            <input
              type="search"
              className="search-input"
              placeholder="Search token, order ID, or dish..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              aria-label="Search sample orders"
            />
          </div>
        </div>

        {filteredOrders.length > 0 ? (
          <section className="orders-grid" aria-label="Orders List">
            {filteredOrders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                onAdvance={advanceOrder}
              />
            ))}
          </section>
        ) : (
          <div className="empty-orders">
            <h3>No matching orders</h3>
            <p>
              Try switching status filters or clearing your search query.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;

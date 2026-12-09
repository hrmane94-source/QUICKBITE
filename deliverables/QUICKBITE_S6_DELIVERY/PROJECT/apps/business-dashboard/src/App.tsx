import { useMemo, useState } from 'react';

import { MenuManagerPanel } from './components/MenuManagerPanel';
import { OrderCard } from './components/OrderCard';
import { OverviewStats } from './components/OverviewStats';
import { StaffLoginView } from './components/StaffLoginView';
import {
  BusinessAuthProvider,
  useBusinessAuth,
} from './state/use-business-auth';
import {
  matchesFilterTab,
  type OrderFilterTab,
  useDashboardOrders,
} from './state/use-dashboard-orders';

type PortalView = 'orders' | 'menu';

const FILTER_TABS: Array<{ id: OrderFilterTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'NEW', label: 'New' },
  { id: 'PREPARING', label: 'Preparing' },
  { id: 'READY', label: 'Ready' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED_REJECTED', label: 'Cancelled / Rejected' },
];

const ROLE_LABELS: Record<string, string> = {
  canteen_owner: 'Canteen Owner',
  canteen_staff: 'Canteen Staff',
  platform_admin: 'Platform Admin',
};

function BusinessPortalContent() {
  const {
    status,
    profile,
    assignments,
    activeCanteen,
    selectCanteen,
    updateActiveCanteenLocal,
    signOut,
  } = useBusinessAuth();

  const [activeView, setActiveView] = useState<PortalView>('orders');
  const [activeTab, setActiveTab] = useState<OrderFilterTab>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [menuItemCount, setMenuItemCount] = useState<number | null>(null);

  const {
    orders,
    counts,
    isLoading,
    isRefreshing,
    realtimeStatus,
    busyOrderIds,
    feedback,
    advanceOrder,
    rejectOrder,
    collectCounterPayment,
    refreshOrders,
    clearFeedback,
  } = useDashboardOrders(
    status === 'authenticated' && activeCanteen ? activeCanteen.id : null
  );

  const tabCounts: Record<OrderFilterTab, number> = {
    ALL: counts.total,
    NEW: counts.placed,
    PREPARING: counts.preparing,
    READY: counts.ready,
    COMPLETED: counts.completed,
    CANCELLED_REJECTED: counts.cancelledRejected,
  };

  const filteredOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return orders.filter((order) => {
      if (!matchesFilterTab(order.status, activeTab)) return false;
      if (!query) return true;
      return (
        order.pickupToken.toLowerCase().includes(query) ||
        order.orderNumber.toLowerCase().includes(query) ||
        order.customerDisplayName.toLowerCase().includes(query) ||
        (order.activeCfPaymentId?.toLowerCase().includes(query) ?? false) ||
        (order.activeCfOrderId?.toLowerCase().includes(query) ?? false) ||
        (order.activeRazorpayPaymentId?.toLowerCase().includes(query) ?? false) ||
        (order.activeRazorpayOrderId?.toLowerCase().includes(query) ?? false) ||
        order.items.some((item) => item.itemName.toLowerCase().includes(query))
      );
    });
  }, [orders, activeTab, searchTerm]);

  if (status === 'loading') {
    return (
      <div className="loading-shell" role="status">
        <div className="loading-card">
          <div className="sidebar__brand">
            <span className="sidebar__wordmark">QuickBite</span>
            <span className="sidebar__underline" />
          </div>
          <p>Restoring staff session and verifying outlet access...</p>
        </div>
      </div>
    );
  }

  if (status !== 'authenticated' || !activeCanteen || !profile) {
    return <StaffLoginView />;
  }

  const realtimePillLabel =
    realtimeStatus === 'live'
      ? 'Live Realtime'
      : realtimeStatus === 'reconnecting'
        ? 'Reconnecting'
        : 'Connecting...';

  const campusLabel = [
    activeCanteen.college?.short_label,
    activeCanteen.location_label,
  ]
    .filter(Boolean)
    .join(' • ');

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
            <div className="sidebar__canteen-header">
              <span className="sidebar__canteen-label">Assigned Outlet</span>
              <span
                className={`sidebar__open-dot ${
                  !activeCanteen.is_active
                    ? 'sidebar__open-dot--onboarding'
                    : activeCanteen.is_open
                      ? 'sidebar__open-dot--open'
                      : 'sidebar__open-dot--closed'
                }`}>
                {!activeCanteen.is_active
                  ? 'Onboarding'
                  : activeCanteen.is_open
                    ? 'Open'
                    : 'Closed'}
              </span>
            </div>
            <div className="sidebar__canteen-name">{activeCanteen.name}</div>
            {campusLabel && (
              <div className="sidebar__canteen-loc">{campusLabel}</div>
            )}

            {assignments.length > 1 && (
              <div className="sidebar__canteen-switcher">
                <label htmlFor="assigned-canteen-select">Switch Outlet</label>
                <select
                  id="assigned-canteen-select"
                  value={activeCanteen.id}
                  onChange={(event) => {
                    selectCanteen(event.target.value);
                    setMenuItemCount(null);
                  }}>
                  {assignments.map((assignment) => (
                    <option
                      key={assignment.canteenId}
                      value={assignment.canteenId}>
                      {assignment.canteen.name}
                      {assignment.canteen.college?.short_label
                        ? ` (${assignment.canteen.college.short_label})`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <nav className="sidebar__nav" aria-label="Dashboard Navigation">
            <button
              type="button"
              className={`sidebar__nav-item ${
                activeView === 'orders' ? 'sidebar__nav-item--active' : ''
              }`}
              onClick={() => setActiveView('orders')}>
              <span>Order Queue</span>
              <span className="sidebar__nav-count">{counts.activeQueue}</span>
            </button>

            <button
              type="button"
              className={`sidebar__nav-item ${
                activeView === 'menu' ? 'sidebar__nav-item--active' : ''
              }`}
              onClick={() => setActiveView('menu')}>
              <span>Menu &amp; Outlet</span>
              <span className="sidebar__nav-count">
                {menuItemCount !== null ? menuItemCount : 'Manage'}
              </span>
            </button>
          </nav>
        </div>

        <div className="sidebar__staff-footer">
          <div className="sidebar__staff-info">
            <div className="sidebar__staff-role">
              {ROLE_LABELS[profile.role] ?? profile.role}
            </div>
            <strong className="sidebar__staff-name">
              {profile.displayName}
            </strong>
            {profile.email && (
              <div className="sidebar__staff-email">{profile.email}</div>
            )}
          </div>

          <button
            type="button"
            className="sidebar__logout-btn"
            onClick={() => void signOut()}>
            Sign Out
          </button>
        </div>
      </aside>

      <main className="main-content">
        {!activeCanteen.is_active && (
          <div className="onboarding-banner" role="status">
            <div className="onboarding-banner__content">
              <strong>Outlet Onboarding in Progress</strong>
              <p>
                <strong>{activeCanteen.name}</strong> is currently inactive and
                hidden from the Student App while menu items, pricing, and
                operating hours are configured.
              </p>
            </div>
            {activeView === 'orders' && (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setActiveView('menu')}>
                Configure Menu &amp; Hours
              </button>
            )}
          </div>
        )}

        {activeView === 'orders' ? (
          <>
            <header className="topbar">
              <div>
                <h1 className="topbar__title">Canteen Order Queue</h1>
                <p className="topbar__subtitle">
                  Live kitchen orders for <strong>{activeCanteen.name}</strong>{' '}
                  • Accept verified paid tokens, track prep stages, and manage
                  pickup.
                </p>
              </div>

              <div className="topbar__actions">
                <span
                  className={`realtime-pill realtime-pill--${realtimeStatus}`}
                  role="status">
                  <span className="realtime-pill__dot" />
                  {realtimePillLabel}
                </span>
                <button
                  type="button"
                  className="reset-btn"
                  disabled={isLoading || isRefreshing}
                  onClick={() => void refreshOrders()}>
                  {isRefreshing ? 'Refreshing...' : 'Refresh Queue'}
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
              <div
                className="filter-tabs"
                role="tablist"
                aria-label="Order Status Filter">
                {FILTER_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`filter-tab ${
                        isActive ? 'filter-tab--active' : ''
                      }`}
                      onClick={() => setActiveTab(tab.id)}>
                      <span>{tab.label}</span>
                      <span className="filter-tab__count">
                        {tabCounts[tab.id]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="search-input-wrap">
                <input
                  type="search"
                  className="search-input"
                  placeholder="Search token, order #, pay ID, student, or dish..."
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  aria-label="Search canteen orders"
                />
              </div>
            </div>

            {isLoading && orders.length === 0 ? (
              <div className="empty-orders">
                <h3>Loading live canteen orders...</h3>
                <p>Fetching active and recent orders from QuickBite.</p>
              </div>
            ) : filteredOrders.length > 0 ? (
              <section className="orders-grid" aria-label="Orders List">
                {filteredOrders.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    isBusy={Boolean(busyOrderIds[order.id])}
                    onAdvance={advanceOrder}
                    onReject={rejectOrder}
                    onCollectPayment={collectCounterPayment}
                  />
                ))}
              </section>
            ) : (
              <div className="empty-orders">
                <h3>No matching orders</h3>
                <p>
                  {orders.length === 0
                    ? `No orders have been placed at ${activeCanteen.name} yet. New student orders will appear here in real time.`
                    : 'Try switching status filters or clearing your search query.'}
                </p>
              </div>
            )}
          </>
        ) : (
          <MenuManagerPanel
            canteen={activeCanteen}
            onCanteenUpdated={updateActiveCanteenLocal}
            onMenuCountChange={setMenuItemCount}
          />
        )}
      </main>
    </div>
  );
}

export function App() {
  return (
    <BusinessAuthProvider>
      <BusinessPortalContent />
    </BusinessAuthProvider>
  );
}

export default App;

import { formatPaiseToInr } from '@quickbite/shared';
import { type FormEvent, useEffect, useMemo, useState } from 'react';

import type { AssignedCanteen } from '../state/use-business-auth';
import {
  type CanteenRow,
  type MenuItemFormInput,
  type MenuItemRow,
  paiseToWholeRupeesInput,
  parsePositiveIntegerRupees,
  useMenuManager,
  VISUAL_VARIANT_OPTIONS,
} from '../state/use-menu-manager';

interface MenuManagerPanelProps {
  canteen: AssignedCanteen;
  onCanteenUpdated: (updated: CanteenRow) => void;
  onMenuCountChange?: (count: number) => void;
}

interface ItemDraftState {
  name: string;
  description: string;
  categoryId: string;
  priceRupeesText: string;
  prepTimeText: string;
  isVeg: boolean;
  isPopular: boolean;
  isAvailable: boolean;
  unavailableReason: string;
  visualVariant: string;
}

function createEmptyItemDraft(defaultCategoryId: string): ItemDraftState {
  return {
    name: '',
    description: '',
    categoryId: defaultCategoryId,
    priceRupeesText: '',
    prepTimeText: '8',
    isVeg: true,
    isPopular: false,
    isAvailable: true,
    unavailableReason: '',
    visualVariant: 'dessert-placeholder',
  };
}

function createDraftFromItem(
  item: MenuItemRow,
  fallbackCategoryId: string
): ItemDraftState {
  return {
    name: item.name,
    description: item.description ?? '',
    categoryId: item.category_id ?? fallbackCategoryId,
    priceRupeesText: paiseToWholeRupeesInput(item.price_paise),
    prepTimeText: String(item.prep_time_minutes),
    isVeg: item.is_veg,
    isPopular: item.is_popular,
    isAvailable: item.is_available,
    unavailableReason: item.unavailable_reason ?? '',
    visualVariant: item.visual_variant || 'dessert-placeholder',
  };
}

export function MenuManagerPanel({
  canteen,
  onCanteenUpdated,
  onMenuCountChange,
}: MenuManagerPanelProps) {
  const {
    categories,
    items,
    isLoading,
    isSavingOutlet,
    isSavingCategory,
    isSavingItem,
    busyItemIds,
    feedback,
    loadMenu,
    updateCanteenSettings,
    createCategory,
    toggleCategoryActive,
    createMenuItem,
    updateMenuItem,
    toggleItemAvailability,
    toggleItemActive,
    clearFeedback,
  } = useMenuManager(canteen.id, onCanteenUpdated);

  // Outlet controls state
  const [isOpen, setIsOpen] = useState(canteen.is_open);
  const [operatingHours, setOperatingHours] = useState(
    canteen.operating_hours ?? ''
  );
  const [closedNotice, setClosedNotice] = useState(
    canteen.closed_notice ?? ''
  );
  const [pickupMinutesText, setPickupMinutesText] = useState(
    String(canteen.estimated_pickup_minutes)
  );
  const [outletError, setOutletError] = useState<string | null>(null);

  // Category creation state
  const [newCategoryName, setNewCategoryName] = useState('');

  // Menu items filter & creation/edit state
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL');
  const [itemSearch, setItemSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createDraft, setCreateDraft] = useState<ItemDraftState>(() =>
    createEmptyItemDraft('')
  );
  const [createValidationError, setCreateValidationError] = useState<
    string | null
  >(null);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ItemDraftState | null>(null);
  const [editValidationError, setEditValidationError] = useState<string | null>(
    null
  );
  const [soldOutReasonDrafts, setSoldOutReasonDrafts] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    setIsOpen(canteen.is_open);
    setOperatingHours(canteen.operating_hours ?? '');
    setClosedNotice(canteen.closed_notice ?? '');
    setPickupMinutesText(String(canteen.estimated_pickup_minutes));
    setOutletError(null);
  }, [
    canteen.id,
    canteen.is_open,
    canteen.operating_hours,
    canteen.closed_notice,
    canteen.estimated_pickup_minutes,
  ]);

  useEffect(() => {
    if (categories.length > 0 && !createDraft.categoryId) {
      setCreateDraft((prev) => ({ ...prev, categoryId: categories[0].id }));
    }
  }, [categories, createDraft.categoryId]);

  useEffect(() => {
    onMenuCountChange?.(items.filter((i) => i.is_active).length);
  }, [items, onMenuCountChange]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [categories]);

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (
        selectedCategoryFilter !== 'ALL' &&
        item.category_id !== selectedCategoryFilter &&
        item.category !== categoryNameMap.get(selectedCategoryFilter)
      ) {
        return false;
      }
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.description ?? '').toLowerCase().includes(query)
      );
    });
  }, [items, selectedCategoryFilter, itemSearch, categoryNameMap]);

  const handleSaveOutlet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedMinutes = Number.parseInt(pickupMinutesText.trim(), 10);
    if (
      !/^\d+$/.test(pickupMinutesText.trim()) ||
      parsedMinutes < 1 ||
      parsedMinutes > 120
    ) {
      setOutletError(
        'Estimated pickup time must be an integer between 1 and 120 minutes.'
      );
      return;
    }
    setOutletError(null);

    await updateCanteenSettings({
      isOpen,
      operatingHours,
      closedNotice,
      estimatedPickupMinutes: parsedMinutes,
    });
  };

  const handleQuickToggleOpen = async () => {
    const nextOpen = !canteen.is_open;
    const parsedMinutes = Number.parseInt(pickupMinutesText.trim(), 10);
    const safeMinutes =
      Number.isInteger(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= 120
        ? parsedMinutes
        : canteen.estimated_pickup_minutes;

    setIsOpen(nextOpen);
    await updateCanteenSettings({
      isOpen: nextOpen,
      operatingHours,
      closedNotice,
      estimatedPickupMinutes: safeMinutes,
    });
  };

  const handleCreateCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await createCategory(newCategoryName);
    if (ok) {
      setNewCategoryName('');
    }
  };

  const validateItemDraft = (
    draft: ItemDraftState
  ): { ok: true; value: MenuItemFormInput } | { ok: false; error: string } => {
    const trimmedName = draft.name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 150) {
      return {
        ok: false,
        error: 'Item name must be between 1 and 150 characters.',
      };
    }

    if (!draft.categoryId) {
      return {
        ok: false,
        error: 'Please select or create a menu category first.',
      };
    }

    const priceRupees = parsePositiveIntegerRupees(draft.priceRupeesText);
    if (priceRupees === null) {
      return {
        ok: false,
        error: 'Enter a whole rupee price between ₹1 and ₹10,000.',
      };
    }

    const prepTrimmed = draft.prepTimeText.trim();
    if (!/^\d+$/.test(prepTrimmed)) {
      return { ok: false, error: 'Prep time must be a whole number (0–120).' };
    }
    const prepTimeMinutes = Number.parseInt(prepTrimmed, 10);
    if (prepTimeMinutes < 0 || prepTimeMinutes > 120) {
      return {
        ok: false,
        error: 'Prep time must be between 0 and 120 minutes.',
      };
    }

    return {
      ok: true,
      value: {
        name: trimmedName,
        description: draft.description,
        categoryId: draft.categoryId,
        priceRupees,
        prepTimeMinutes,
        isVeg: draft.isVeg,
        isPopular: draft.isPopular,
        isAvailable: draft.isAvailable,
        unavailableReason: draft.unavailableReason,
        visualVariant: draft.visualVariant,
      },
    };
  };

  const handleCreateItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validated = validateItemDraft(createDraft);
    if (!validated.ok) {
      setCreateValidationError(validated.error);
      return;
    }

    setCreateValidationError(null);
    const ok = await createMenuItem(validated.value);
    if (ok) {
      setCreateDraft(createEmptyItemDraft(categories[0]?.id ?? ''));
      setShowCreateForm(false);
    }
  };

  const handleStartEdit = (item: MenuItemRow) => {
    const fallbackCategoryId =
      categories.find((c) => c.name === item.category)?.id ??
      categories[0]?.id ??
      '';
    setEditingItemId(item.id);
    setEditDraft(createDraftFromItem(item, fallbackCategoryId));
    setEditValidationError(null);
  };

  const handleSaveEdit = async (
    event: FormEvent<HTMLFormElement>,
    itemId: string
  ) => {
    event.preventDefault();
    if (!editDraft) return;
    const validated = validateItemDraft(editDraft);
    if (!validated.ok) {
      setEditValidationError(validated.error);
      return;
    }

    setEditValidationError(null);
    const ok = await updateMenuItem(itemId, validated.value);
    if (ok) {
      setEditingItemId(null);
      setEditDraft(null);
    }
  };

  const availableCount = items.filter(
    (i) => i.is_active && i.is_available
  ).length;
  const soldOutCount = items.filter(
    (i) => i.is_active && !i.is_available
  ).length;

  return (
    <div className="menu-manager">
      <header className="topbar">
        <div>
          <h1 className="topbar__title">Menu &amp; Outlet Operations</h1>
          <p className="topbar__subtitle">
            Control open/closed status, pickup estimates, categories, and live
            item availability for {canteen.name}.
          </p>
        </div>

        <div className="topbar__actions">
          <span
            className={`outlet-status-pill ${
              canteen.is_open
                ? 'outlet-status-pill--open'
                : 'outlet-status-pill--closed'
            }`}>
            {canteen.is_open ? 'Outlet Open' : 'Outlet Closed'}
          </span>
          <button
            type="button"
            className="reset-btn"
            onClick={() => void loadMenu()}
            disabled={isLoading}>
            {isLoading ? 'Refreshing...' : 'Refresh Menu'}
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

      {/* Section 1: Canteen Status Controls */}
      <section className="panel-card" aria-label="Canteen Status Controls">
        <div className="panel-card__header">
          <div>
            <h2>Outlet Status &amp; Pickup Settings</h2>
            <p>
              Changes update the Student App in real time and control whether
              students can place new orders.
            </p>
            <div className="outlet-payment-flags">
              {canteen.is_pilot && (
                <span className="outlet-flag-chip outlet-flag-chip--brand">
                  Pilot Outlet
                </span>
              )}
              <span
                className={`outlet-flag-chip ${
                  canteen.online_payments_enabled
                    ? 'outlet-flag-chip--enabled'
                    : 'outlet-flag-chip--disabled'
                }`}>
                Online (Cashfree):{' '}
                {canteen.online_payments_enabled ? 'Enabled' : 'Disabled'}
              </span>
              <span
                className={`outlet-flag-chip ${
                  canteen.counter_payments_enabled
                    ? 'outlet-flag-chip--enabled'
                    : 'outlet-flag-chip--disabled'
                }`}>
                Pay at Counter:{' '}
                {canteen.counter_payments_enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className={canteen.is_open ? 'danger-outline-btn' : 'action-btn'}
            disabled={isSavingOutlet}
            onClick={() => void handleQuickToggleOpen()}>
            {canteen.is_open ? 'Close Outlet Now' : 'Open Outlet Now'}
          </button>
        </div>

        <form className="outlet-form" onSubmit={handleSaveOutlet}>
          <div className="outlet-form__grid">
            <div className="form-field">
              <label htmlFor="outlet-open-select">Accepting Orders</label>
              <select
                id="outlet-open-select"
                value={isOpen ? 'open' : 'closed'}
                onChange={(e) => setIsOpen(e.target.value === 'open')}
                disabled={isSavingOutlet}>
                <option value="open">Open — Accepting student orders</option>
                <option value="closed">
                  Closed — Pause incoming orders
                </option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="outlet-pickup-minutes">
                Estimated Pickup (minutes)
              </label>
              <input
                id="outlet-pickup-minutes"
                type="number"
                min={1}
                max={120}
                step={1}
                value={pickupMinutesText}
                onChange={(e) => setPickupMinutesText(e.target.value)}
                disabled={isSavingOutlet}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="outlet-hours">Operating Hours</label>
              <input
                id="outlet-hours"
                type="text"
                placeholder="e.g. 8:30 AM – 6:30 PM"
                value={operatingHours}
                onChange={(e) => setOperatingHours(e.target.value)}
                disabled={isSavingOutlet}
                maxLength={120}
              />
            </div>

            <div className="form-field outlet-form__wide">
              <label htmlFor="outlet-closed-notice">
                Closed Notice (shown to students when closed)
              </label>
              <input
                id="outlet-closed-notice"
                type="text"
                placeholder="e.g. Closed for afternoon prep — reopening at 3:30 PM"
                value={closedNotice}
                onChange={(e) => setClosedNotice(e.target.value)}
                disabled={isSavingOutlet}
                maxLength={240}
              />
            </div>
          </div>

          {outletError && <p className="form-error">{outletError}</p>}

          <div className="outlet-form__actions">
            <button
              type="submit"
              className="action-btn"
              disabled={isSavingOutlet}>
              {isSavingOutlet ? 'Saving Outlet...' : 'Save Outlet Settings'}
            </button>
          </div>
        </form>
      </section>

      {/* Section 2: Categories */}
      <section className="panel-card" aria-label="Menu Categories">
        <div className="panel-card__header">
          <div>
            <h2>Menu Categories ({categories.length})</h2>
            <p>
              Organize dishes into clear sections for students browsing{' '}
              {canteen.name}.
            </p>
          </div>
        </div>

        <div className="categories-row">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className={`category-chip ${
                cat.is_active ? '' : 'category-chip--inactive'
              }`}>
              <span className="category-chip__name">{cat.name}</span>
              <button
                type="button"
                className="category-chip__toggle"
                onClick={() =>
                  void toggleCategoryActive(cat.id, !cat.is_active)
                }>
                {cat.is_active ? 'Active' : 'Hidden'}
              </button>
            </div>
          ))}
          {categories.length === 0 && !isLoading && (
            <span className="muted-note">
              No categories yet. Add your first category to start creating menu
              items.
            </span>
          )}
        </div>

        <form className="category-add-form" onSubmit={handleCreateCategory}>
          <input
            type="text"
            placeholder="New category name (e.g. Beverages, South Indian)"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            maxLength={50}
            disabled={isSavingCategory}
            required
          />
          <button
            type="submit"
            className="secondary-btn"
            disabled={isSavingCategory || !newCategoryName.trim()}>
            {isSavingCategory ? 'Adding...' : '+ Add Category'}
          </button>
        </form>
      </section>

      {/* Section 3: Menu Items */}
      <section className="panel-card" aria-label="Menu Items">
        <div className="panel-card__header">
          <div>
            <h2>
              Menu Items ({items.length}) • {availableCount} Available,{' '}
              {soldOutCount} Sold Out
            </h2>
            <p>
              All prices are stored in integer paise. Toggle availability
              instantly when items sell out.
            </p>
          </div>
          <button
            type="button"
            className="action-btn"
            onClick={() => {
              setCreateValidationError(null);
              if (!createDraft.categoryId && categories[0]) {
                setCreateDraft((prev) => ({
                  ...prev,
                  categoryId: categories[0].id,
                }));
              }
              setShowCreateForm((prev) => !prev);
            }}>
            {showCreateForm ? 'Close New Item Form' : '+ Add Menu Item'}
          </button>
        </div>

        {showCreateForm && (
          <form className="item-form-box" onSubmit={handleCreateItem}>
            <h3>Add New Menu Item</h3>
            <div className="item-form-grid">
              <div className="form-field">
                <label htmlFor="new-item-name">Item Name</label>
                <input
                  id="new-item-name"
                  type="text"
                  placeholder="e.g. Cheese Vada Pav"
                  value={createDraft.name}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                  maxLength={150}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="new-item-category">Category</label>
                <select
                  id="new-item-category"
                  value={createDraft.categoryId}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      categoryId: e.target.value,
                    }))
                  }
                  required>
                  {categories.length === 0 && (
                    <option value="">Create a category first</option>
                  )}
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="new-item-price">Price (whole ₹)</label>
                <input
                  id="new-item-price"
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  placeholder="e.g. 35"
                  value={createDraft.priceRupeesText}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      priceRupeesText: e.target.value,
                    }))
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="new-item-prep">Prep Time (mins)</label>
                <input
                  id="new-item-prep"
                  type="number"
                  min={0}
                  max={120}
                  step={1}
                  value={createDraft.prepTimeText}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      prepTimeText: e.target.value,
                    }))
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="new-item-variant">Card Visual</label>
                <select
                  id="new-item-variant"
                  value={createDraft.visualVariant}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      visualVariant: e.target.value,
                    }))
                  }>
                  {VISUAL_VARIANT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field item-form-grid__wide">
                <label htmlFor="new-item-desc">Description (optional)</label>
                <input
                  id="new-item-desc"
                  type="text"
                  placeholder="Short description shown on menu card"
                  value={createDraft.description}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  maxLength={300}
                />
              </div>
            </div>

            <div className="item-checkboxes">
              <label className="checkbox-pill">
                <input
                  type="checkbox"
                  checked={createDraft.isVeg}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      isVeg: e.target.checked,
                    }))
                  }
                />
                <span>Vegetarian</span>
              </label>

              <label className="checkbox-pill">
                <input
                  type="checkbox"
                  checked={createDraft.isPopular}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      isPopular: e.target.checked,
                    }))
                  }
                />
                <span>Mark Popular</span>
              </label>

              <label className="checkbox-pill">
                <input
                  type="checkbox"
                  checked={createDraft.isAvailable}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      isAvailable: e.target.checked,
                    }))
                  }
                />
                <span>Available Now</span>
              </label>
            </div>

            {!createDraft.isAvailable && (
              <div className="form-field">
                <label htmlFor="new-item-soldout-reason">
                  Sold-out Reason (optional)
                </label>
                <input
                  id="new-item-soldout-reason"
                  type="text"
                  placeholder="Sold out at counter"
                  value={createDraft.unavailableReason}
                  onChange={(e) =>
                    setCreateDraft((prev) => ({
                      ...prev,
                      unavailableReason: e.target.value,
                    }))
                  }
                />
              </div>
            )}

            {createValidationError && (
              <p className="form-error">{createValidationError}</p>
            )}

            <div className="item-form-actions">
              <button
                type="button"
                className="secondary-btn"
                disabled={isSavingItem}
                onClick={() => setShowCreateForm(false)}>
                Cancel
              </button>
              <button
                type="submit"
                className="action-btn"
                disabled={isSavingItem || categories.length === 0}>
                {isSavingItem ? 'Creating Item...' : 'Create Menu Item'}
              </button>
            </div>
          </form>
        )}

        <div className="menu-controls-row">
          <div className="filter-tabs" role="tablist" aria-label="Menu Category Filter">
            <button
              type="button"
              className={`filter-tab ${
                selectedCategoryFilter === 'ALL' ? 'filter-tab--active' : ''
              }`}
              onClick={() => setSelectedCategoryFilter('ALL')}>
              <span>All Items</span>
              <span className="filter-tab__count">{items.length}</span>
            </button>
            {categories.map((cat) => {
              const count = items.filter(
                (i) => i.category_id === cat.id || i.category === cat.name
              ).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`filter-tab ${
                    selectedCategoryFilter === cat.id
                      ? 'filter-tab--active'
                      : ''
                  }`}
                  onClick={() => setSelectedCategoryFilter(cat.id)}>
                  <span>{cat.name}</span>
                  <span className="filter-tab__count">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="search-input-wrap">
            <input
              type="search"
              className="search-input"
              placeholder="Search menu item..."
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              aria-label="Search menu items"
            />
          </div>
        </div>

        {isLoading && items.length === 0 ? (
          <div className="empty-orders">
            <h3>Loading canteen menu...</h3>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="empty-orders">
            <h3>No menu items found</h3>
            <p>
              Try selecting another category or add a new item using the button
              above.
            </p>
          </div>
        ) : (
          <div className="menu-items-list">
            {filteredItems.map((item) => {
              const isBusy = Boolean(busyItemIds[item.id]);
              const isEditing = editingItemId === item.id && editDraft !== null;
              const soldOutReasonValue =
                soldOutReasonDrafts[item.id] ??
                item.unavailable_reason ??
                'Sold out at counter';

              return (
                <article
                  key={item.id}
                  className={`menu-item-card ${
                    !item.is_available ? 'menu-item-card--soldout' : ''
                  } ${!item.is_active ? 'menu-item-card--archived' : ''}`}>
                  <div className="menu-item-card__top">
                    <div className="menu-item-card__main">
                      <div className="menu-item-card__title-row">
                        <span
                          className={`veg-dot ${
                            item.is_veg ? 'veg-dot--veg' : 'veg-dot--nonveg'
                          }`}
                        />
                        <strong className="menu-item-card__name">
                          {item.name}
                        </strong>
                        <span className="menu-item-card__cat">
                          {item.category}
                        </span>
                        {item.is_popular && (
                          <span className="menu-item-badge menu-item-badge--popular">
                            Popular
                          </span>
                        )}
                        {!item.is_active && (
                          <span className="menu-item-badge menu-item-badge--archived">
                            Archived
                          </span>
                        )}
                      </div>

                      {item.description && (
                        <p className="menu-item-card__desc">
                          {item.description}
                        </p>
                      )}

                      <div className="menu-item-card__meta">
                        <strong className="menu-item-card__price">
                          {formatPaiseToInr(item.price_paise)}
                        </strong>
                        <span>• {item.prep_time_minutes} min prep</span>
                        <span>
                          •{' '}
                          {!item.is_active
                            ? 'Archived (hidden from Student Menu)'
                            : item.is_available
                              ? 'Available on Student Menu'
                              : `Sold Out (${item.unavailable_reason || 'Sold out at counter'})`}
                        </span>
                      </div>
                    </div>

                    <div className="menu-item-card__actions">
                      <button
                        type="button"
                        className={
                          item.is_available
                            ? 'danger-outline-btn'
                            : 'action-btn'
                        }
                        disabled={isBusy}
                        onClick={() =>
                          void toggleItemAvailability(
                            item.id,
                            !item.is_available,
                            soldOutReasonValue
                          )
                        }>
                        {isBusy
                          ? 'Saving...'
                          : item.is_available
                            ? 'Mark Sold Out'
                            : 'Mark Available'}
                      </button>

                      <button
                        type="button"
                        className="secondary-btn"
                        disabled={isBusy}
                        onClick={() =>
                          isEditing
                            ? setEditingItemId(null)
                            : handleStartEdit(item)
                        }>
                        {isEditing ? 'Close Edit' : 'Edit'}
                      </button>

                      <button
                        type="button"
                        className="secondary-btn"
                        disabled={isBusy}
                        onClick={() =>
                          void toggleItemActive(item.id, !item.is_active)
                        }>
                        {item.is_active ? 'Archive' : 'Restore'}
                      </button>
                    </div>
                  </div>

                  {!item.is_available && !isEditing && (
                    <div className="soldout-reason-bar">
                      <label htmlFor={`soldout-reason-${item.id}`}>
                        Sold-out note:
                      </label>
                      <input
                        id={`soldout-reason-${item.id}`}
                        type="text"
                        value={soldOutReasonValue}
                        onChange={(e) =>
                          setSoldOutReasonDrafts((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        disabled={isBusy}
                        placeholder="Sold out at counter"
                        maxLength={120}
                      />
                      <button
                        type="button"
                        className="secondary-btn"
                        disabled={isBusy}
                        onClick={() =>
                          void toggleItemAvailability(
                            item.id,
                            false,
                            soldOutReasonValue
                          )
                        }>
                        Save Note
                      </button>
                    </div>
                  )}

                  {isEditing && editDraft && (
                    <form
                      className="item-edit-inline"
                      onSubmit={(e) => void handleSaveEdit(e, item.id)}>
                      <div className="item-form-grid">
                        <div className="form-field">
                          <label htmlFor={`edit-name-${item.id}`}>Name</label>
                          <input
                            id={`edit-name-${item.id}`}
                            type="text"
                            value={editDraft.name}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev ? { ...prev, name: e.target.value } : prev
                              )
                            }
                            maxLength={150}
                            required
                          />
                        </div>

                        <div className="form-field">
                          <label htmlFor={`edit-cat-${item.id}`}>
                            Category
                          </label>
                          <select
                            id={`edit-cat-${item.id}`}
                            value={editDraft.categoryId}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, categoryId: e.target.value }
                                  : prev
                              )
                            }
                            required>
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="form-field">
                          <label htmlFor={`edit-price-${item.id}`}>
                            Price (whole ₹)
                          </label>
                          <input
                            id={`edit-price-${item.id}`}
                            type="number"
                            min={1}
                            max={10000}
                            step={1}
                            value={editDraft.priceRupeesText}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, priceRupeesText: e.target.value }
                                  : prev
                              )
                            }
                            required
                          />
                        </div>

                        <div className="form-field">
                          <label htmlFor={`edit-prep-${item.id}`}>
                            Prep Time (mins)
                          </label>
                          <input
                            id={`edit-prep-${item.id}`}
                            type="number"
                            min={0}
                            max={120}
                            step={1}
                            value={editDraft.prepTimeText}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, prepTimeText: e.target.value }
                                  : prev
                              )
                            }
                            required
                          />
                        </div>

                        <div className="form-field">
                          <label htmlFor={`edit-variant-${item.id}`}>
                            Card Visual
                          </label>
                          <select
                            id={`edit-variant-${item.id}`}
                            value={editDraft.visualVariant}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, visualVariant: e.target.value }
                                  : prev
                              )
                            }>
                            {VISUAL_VARIANT_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="form-field item-form-grid__wide">
                          <label htmlFor={`edit-desc-${item.id}`}>
                            Description
                          </label>
                          <input
                            id={`edit-desc-${item.id}`}
                            type="text"
                            value={editDraft.description}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, description: e.target.value }
                                  : prev
                              )
                            }
                            maxLength={300}
                          />
                        </div>
                      </div>

                      <div className="item-checkboxes">
                        <label className="checkbox-pill">
                          <input
                            type="checkbox"
                            checked={editDraft.isVeg}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, isVeg: e.target.checked }
                                  : prev
                              )
                            }
                          />
                          <span>Vegetarian</span>
                        </label>

                        <label className="checkbox-pill">
                          <input
                            type="checkbox"
                            checked={editDraft.isPopular}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, isPopular: e.target.checked }
                                  : prev
                              )
                            }
                          />
                          <span>Popular</span>
                        </label>

                        <label className="checkbox-pill">
                          <input
                            type="checkbox"
                            checked={editDraft.isAvailable}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? { ...prev, isAvailable: e.target.checked }
                                  : prev
                              )
                            }
                          />
                          <span>Available</span>
                        </label>
                      </div>

                      {!editDraft.isAvailable && (
                        <div className="form-field">
                          <label htmlFor={`edit-reason-${item.id}`}>
                            Sold-out Reason
                          </label>
                          <input
                            id={`edit-reason-${item.id}`}
                            type="text"
                            value={editDraft.unavailableReason}
                            onChange={(e) =>
                              setEditDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      unavailableReason: e.target.value,
                                    }
                                  : prev
                              )
                            }
                            placeholder="Sold out at counter"
                          />
                        </div>
                      )}

                      {editValidationError && (
                        <p className="form-error">{editValidationError}</p>
                      )}

                      <div className="item-form-actions">
                        <button
                          type="button"
                          className="secondary-btn"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingItemId(null);
                            setEditDraft(null);
                          }}>
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="action-btn"
                          disabled={isBusy}>
                          {isBusy ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

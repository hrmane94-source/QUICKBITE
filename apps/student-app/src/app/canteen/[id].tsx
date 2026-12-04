import { router, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { FloatingCartBar } from '@/components/floating-cart-bar';
import { CanteenBanner, FoodThumbnail } from '@/components/food-thumbnail';
import { ColorTokens, Radii } from '@/constants/theme';
import {
  formatRupeesFromPaise,
  getCanteenById,
  getMenuItemsForCanteen,
  SAMPLE_CANTEENS,
  type MenuCategory,
  type SampleMenuItem,
} from '@/data/sample-catalog';
import { useCart } from '@/state/cart-context';

interface MenuItemRowProps {
  item: SampleMenuItem;
  qty: number;
  showDivider: boolean;
  onAdd: (item: SampleMenuItem) => void;
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
}

const MenuItemRow = memo(function MenuItemRow({
  item,
  qty,
  showDivider,
  onAdd,
  onIncrement,
  onDecrement,
}: MenuItemRowProps) {
  const unavailable = !item.isAvailable;

  return (
    <View style={[styles.menuRow, showDivider && styles.menuRowDivider]}>
      <FoodThumbnail
        variant={item.visualVariant}
        isVeg={item.isVeg}
        size={84}
        muted={unavailable}
      />

      <View style={styles.itemInfo}>
        <Text
          style={[styles.itemName, unavailable && styles.itemNameMuted]}
          numberOfLines={1}>
          {item.name}
        </Text>
        {item.description ? (
          <Text style={styles.itemDesc} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}
        <View style={styles.itemMetaRow}>
          <Text style={styles.itemPrep}>~{item.prepTimeMinutes} min prep</Text>
          {unavailable ? (
            <View style={styles.unavailableBadge}>
              <Text style={styles.unavailableBadgeText}>Unavailable</Text>
            </View>
          ) : (
            <View style={styles.availableBadge}>
              <Text style={styles.availableBadgeText}>Available</Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.itemActions}>
        <Text style={[styles.itemPrice, unavailable && styles.itemNameMuted]}>
          {formatRupeesFromPaise(item.pricePaise)}
        </Text>

        {unavailable ? (
          <View style={styles.disabledAddBtn}>
            <Text style={styles.disabledAddText}>Sold out</Text>
          </View>
        ) : qty === 0 ? (
          <Pressable
            onPress={() => onAdd(item)}
            style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Add ${item.name} to cart`}>
            <Text style={styles.addBtnText}>ADD</Text>
          </Pressable>
        ) : (
          <View style={styles.stepper}>
            <Pressable
              onPress={() => onDecrement(item.id)}
              hitSlop={6}
              style={styles.stepperBtn}
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${item.name} quantity`}>
              <AppIcon name="remove" size={14} color={ColorTokens.brand.primary} />
            </Pressable>
            <Text style={styles.stepperValue}>{qty}</Text>
            <Pressable
              onPress={() => onIncrement(item.id)}
              hitSlop={6}
              style={styles.stepperBtn}
              accessibilityRole="button"
              accessibilityLabel={`Increase ${item.name} quantity`}>
              <AppIcon name="add" size={14} color={ColorTokens.brand.primary} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
});

export default function CanteenMenuScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { addItem, incrementItem, decrementItem, getItemQuantity, totalItems } = useCart();

  const canteen = useMemo(
    () => getCanteenById(id ?? '') ?? SAMPLE_CANTEENS[0],
    [id]
  );

  const allMenuItems = useMemo(
    () => getMenuItemsForCanteen(canteen.id),
    [canteen.id]
  );

  const categories = canteen.categories;
  const [selectedCategory, setSelectedCategory] = useState<MenuCategory>(
    categories[0] ?? 'All'
  );
  const [searchQuery, setSearchQuery] = useState('');

  const activeCategory = categories.includes(selectedCategory)
    ? selectedCategory
    : (categories[0] ?? 'All');

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const visibleItems = useMemo(() => {
    return allMenuItems.filter((item) => {
      const matchesCategory =
        activeCategory === 'All' || item.category === activeCategory;
      if (!matchesCategory) return false;
      if (!trimmedQuery) return true;
      return (
        item.name.toLowerCase().includes(trimmedQuery) ||
        (item.description ?? '').toLowerCase().includes(trimmedQuery)
      );
    });
  }, [allMenuItems, activeCategory, trimmedQuery]);

  const handleClearFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('All');
  }, []);

  return (
    <View style={styles.screen}>
      {/* Top Banner with Floating Back & Cart Controls */}
      <View style={styles.bannerWrap}>
        <CanteenBanner
          subtitle={`${canteen.campusLabel} • Sample Kitchen`}
          height={176 + insets.top * 0.35}
        />

        <View style={[styles.topControls, { top: Math.max(insets.top + 8, 18) }]}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.circleBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <AppIcon name="back" size={20} color="#FAF9F4" />
          </Pressable>

          <Pressable
            onPress={() => router.push('/cart')}
            style={({ pressed }) => [styles.topCartBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Open cart with ${totalItems} items`}>
            <AppIcon name="bag" size={18} color="#FAF9F4" />
            {totalItems > 0 && (
              <View style={styles.topCartBadge}>
                <Text style={styles.topCartBadgeText}>{totalItems}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {/* Overlapping Rounded Menu Sheet */}
      <View style={styles.sheet}>
        <View style={styles.sheetHeader}>
          <View style={styles.titleRow}>
            <Text style={styles.canteenTitle} numberOfLines={1}>
              {canteen.name}
            </Text>
            <View style={styles.sampleBadge}>
              <Text style={styles.sampleBadgeText}>Sample menu</Text>
            </View>
          </View>

          <View style={styles.locationRow}>
            <AppIcon name="location" size={14} color={ColorTokens.text.secondary} />
            <Text style={styles.locationText} numberOfLines={1}>
              {canteen.campusLabel} • {canteen.locationLabel}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.pickupPill}>
              <AppIcon name="clock" size={13} color={ColorTokens.brand.primary} />
              <Text style={styles.pickupPillText}>
                ~{canteen.estimatedPickupMinutes} min est. pickup
              </Text>
            </View>

            <View
              style={[
                styles.statusPill,
                !canteen.isOpen && styles.statusPillClosed,
              ]}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: canteen.isOpen
                      ? ColorTokens.feedback.success
                      : ColorTokens.feedback.error,
                  },
                ]}
              />
              <Text style={styles.statusPillText}>
                {canteen.isOpen ? 'Open (sample)' : 'Closed'}
              </Text>
            </View>
          </View>

          {/* Menu Search Bar */}
          <View style={styles.searchBar}>
            <AppIcon name="search" size={18} color={ColorTokens.text.secondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={`Search in ${canteen.name}`}
              placeholderTextColor={ColorTokens.text.muted}
              style={styles.searchInput}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <Pressable
                onPress={() => setSearchQuery('')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear menu search">
                <AppIcon name="close" size={17} color={ColorTokens.text.secondary} />
              </Pressable>
            )}
          </View>

          {/* Horizontally Scrollable Categories */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabsScroll}
            contentContainerStyle={styles.tabsRow}>
            {categories.map((category) => {
              const isActive = category === activeCategory;
              return (
                <Pressable
                  key={category}
                  onPress={() => setSelectedCategory(category)}
                  style={[styles.tabBtn, isActive && styles.tabBtnActive]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}>
                  <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                    {category}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          style={styles.menuScroll}
          contentContainerStyle={[
            styles.menuList,
            { paddingBottom: totalItems > 0 ? 112 : Math.max(insets.bottom + 24, 32) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          {visibleItems.length > 0 ? (
            visibleItems.map((item, idx) => (
              <MenuItemRow
                key={item.id}
                item={item}
                qty={getItemQuantity(item.id)}
                showDivider={idx < visibleItems.length - 1}
                onAdd={addItem}
                onIncrement={incrementItem}
                onDecrement={decrementItem}
              />
            ))
          ) : (
            <View style={styles.emptyResults}>
              <View style={styles.emptyIconCircle}>
                <AppIcon name="search" size={24} color={ColorTokens.brand.primary} />
              </View>
              <Text style={styles.emptyTitle}>No matching items</Text>
              <Text style={styles.emptySub}>
                {trimmedQuery
                  ? `No dishes match "${searchQuery}" in ${activeCategory}.`
                  : `No items listed under ${activeCategory} right now.`}
              </Text>
              <Pressable
                onPress={handleClearFilters}
                style={({ pressed }) => [styles.clearFilterBtn, pressed && styles.pressed]}>
                <Text style={styles.clearFilterText}>Show all items</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </View>

      <FloatingCartBar bottomOffset={Math.max(insets.bottom + 10, 18)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
  },
  bannerWrap: {
    position: 'relative',
  },
  topControls: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(7, 59, 58, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCartBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(7, 59, 58, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  topCartBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: ColorTokens.brand.accent,
    borderWidth: 1.5,
    borderColor: ColorTokens.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  topCartBadgeText: {
    color: ColorTokens.brand.primary,
    fontSize: 10.5,
    fontWeight: '800',
  },
  sheet: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -24,
    paddingTop: 18,
  },
  sheetHeader: {
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
    paddingBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  canteenTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    flex: 1,
  },
  sampleBadge: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  sampleBadgeText: {
    color: ColorTokens.text.secondary,
    fontSize: 11,
    fontWeight: '600',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  locationText: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
    flex: 1,
  },
  metaRow: {
    marginTop: 10,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  pickupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ColorTokens.brand.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  pickupPillText: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  statusPillClosed: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusPillText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    color: ColorTokens.brand.textPrimary,
    fontSize: 14,
    paddingVertical: 0,
  },
  tabsScroll: {
    marginHorizontal: -18,
  },
  tabsRow: {
    paddingHorizontal: 18,
    gap: 8,
  },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
  },
  tabBtnActive: {
    backgroundColor: ColorTokens.brand.primary,
    borderColor: ColorTokens.brand.primary,
  },
  tabText: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  tabTextActive: {
    color: '#FAF9F4',
  },
  menuScroll: {
    flex: 1,
  },
  menuList: {
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  menuRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  itemInfo: {
    flex: 1,
    gap: 3,
  },
  itemName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  itemNameMuted: {
    color: ColorTokens.text.muted,
  },
  itemDesc: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  itemPrep: {
    color: ColorTokens.text.muted,
    fontSize: 11.5,
    fontWeight: '500',
  },
  availableBadge: {
    backgroundColor: ColorTokens.brand.accentSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  availableBadgeText: {
    color: ColorTokens.brand.primary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  unavailableBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  unavailableBadgeText: {
    color: '#B91C1C',
    fontSize: 10.5,
    fontWeight: '700',
  },
  itemActions: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    minWidth: 84,
  },
  itemPrice: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  addBtn: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: Radii.sm,
  },
  addBtnText: {
    color: '#FAF9F4',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  disabledAddBtn: {
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.sm,
  },
  disabledAddText: {
    color: ColorTokens.text.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 8,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accent,
  },
  stepperBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '800',
    minWidth: 14,
    textAlign: 'center',
  },
  emptyResults: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
    gap: 8,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  emptySub: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
  },
  clearFilterBtn: {
    marginTop: 6,
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radii.md,
  },
  clearFilterText: {
    color: '#FAF9F4',
    fontSize: 13.5,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});

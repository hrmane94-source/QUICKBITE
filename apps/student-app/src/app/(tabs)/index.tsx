import { type Href, router } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { FloatingCartBar } from '@/components/floating-cart-bar';
import { CanteenBanner, FoodThumbnail } from '@/components/food-thumbnail';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import {
  formatOperatingHours,
  formatRupeesFromPaise,
  type SampleMenuItem,
} from '@/data/sample-catalog';
import { useCart } from '@/state/cart-context';
import { useNotifications } from '@/state/notification-context';

interface PopularDishCardProps {
  dish: SampleMenuItem;
  qty: number;
  cardWidth: number;
  isCanteenClosed: boolean;
  onOpenCanteen: (canteenId: string) => void;
  onAddDish: (dish: SampleMenuItem) => void;
  onBlockedPress: (dish: SampleMenuItem) => void;
}

const PopularDishCard = memo(function PopularDishCard({
  dish,
  qty,
  cardWidth,
  isCanteenClosed,
  onOpenCanteen,
  onAddDish,
  onBlockedPress,
}: PopularDishCardProps) {
  const imageWidth = cardWidth - 16;
  const imageHeight = Math.round(imageWidth * 0.78);
  const isBlocked = isCanteenClosed || !dish.isAvailable;
  const blockedLabel = isCanteenClosed ? 'Closed' : 'Unavailable';

  return (
    <Pressable
      onPress={() => onOpenCanteen(dish.canteenId)}
      style={({ pressed }) => [
        styles.dishCard,
        isBlocked && styles.dishCardMuted,
        { width: cardWidth },
        pressed && styles.cardPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${dish.name}, ${formatRupeesFromPaise(dish.pricePaise)}${
        isBlocked ? `, ${blockedLabel}` : ''
      }`}>
      <FoodThumbnail
        variant={dish.visualVariant}
        isVeg={dish.isVeg}
        width={imageWidth}
        height={imageHeight}
        borderRadius={12}
        muted={isBlocked}
      />
      <View style={styles.dishBody}>
        <Text
          style={[styles.dishName, isBlocked && styles.dishNameMuted]}
          numberOfLines={1}>
          {dish.name}
        </Text>
        <View style={styles.dishBottomRow}>
          <Text style={[styles.dishPrice, isBlocked && styles.dishNameMuted]}>
            {formatRupeesFromPaise(dish.pricePaise)}
          </Text>
          {isBlocked ? (
            <Pressable
              onPress={() => onBlockedPress(dish)}
              hitSlop={6}
              style={({ pressed }) => [
                styles.blockedDishBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${dish.name} is ${blockedLabel}. Tap for details.`}>
              <Text style={styles.blockedDishBtnText}>{blockedLabel}</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => onAddDish(dish)}
              hitSlop={6}
              style={({ pressed }) => [
                styles.quickAddBtn,
                qty > 0 && styles.quickAddBtnActive,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Add ${dish.name} to cart`}>
              {qty > 0 ? (
                <Text style={styles.quickAddCount}>{qty}</Text>
              ) : (
                <AppIcon name="add" size={18} color={ColorTokens.brand.primary} />
              )}
            </Pressable>
          )}
        </View>
      </View>
    </Pressable>
  );
});

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const {
    selectedCampusId,
    setSelectedCampusId,
    addItem,
    getItemQuantity,
    totalItems,
    menuItems,
    isCatalogLoading,
    catalogError,
    isLiveCatalog,
    refreshCatalog,
    getActiveCampuses,
    getCampusById,
    getCanteenById,
    getCanteensForCampus,
  } = useCart();
  const { unreadCount } = useNotifications();

  const [searchQuery, setSearchQuery] = useState('');
  const [campusModalVisible, setCampusModalVisible] = useState(false);
  const [blockedFeedback, setBlockedFeedback] = useState<string | null>(null);

  const popularCardWidth = useMemo(
    () => Math.min(172, Math.max(146, Math.round((Math.min(windowWidth, MaxContentWidth) - 36 - 12) * 0.45))),
    [windowWidth]
  );

  const selectedCampus = getCampusById(selectedCampusId);
  const campusCanteens = useMemo(
    () => getCanteensForCampus(selectedCampusId),
    [getCanteensForCampus, selectedCampusId]
  );

  const campusCanteenMap = useMemo(
    () => new Map(campusCanteens.map((c) => [c.id, c])),
    [campusCanteens]
  );

  const campusCanteenIds = useMemo(
    () => new Set(campusCanteens.map((c) => c.id)),
    [campusCanteens]
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredCanteens = useMemo(() => {
    if (!trimmedQuery) return campusCanteens;
    return campusCanteens.filter((canteen) => {
      const canteenMatch =
        canteen.name.toLowerCase().includes(trimmedQuery) ||
        (canteen.description ?? '').toLowerCase().includes(trimmedQuery);
      const dishMatch = menuItems.some(
        (item) =>
          item.canteenId === canteen.id &&
          item.name.toLowerCase().includes(trimmedQuery)
      );
      return canteenMatch || dishMatch;
    });
  }, [campusCanteens, menuItems, trimmedQuery]);

  const popularDishes = useMemo<SampleMenuItem[]>(() => {
    const campusDishes = menuItems.filter((item) =>
      campusCanteenIds.has(item.canteenId)
    );
    if (trimmedQuery) {
      return campusDishes.filter(
        (item) =>
          item.name.toLowerCase().includes(trimmedQuery) ||
          (item.description ?? '').toLowerCase().includes(trimmedQuery)
      );
    }
    const popular = campusDishes.filter((item) => item.isPopular);
    return popular.length > 0 ? popular : campusDishes.slice(0, 6);
  }, [campusCanteenIds, menuItems, trimmedQuery]);

  const featuredCanteen = filteredCanteens[0];
  const secondaryCanteens = filteredCanteens.slice(1);
  const hasZeroSearchResults =
    trimmedQuery.length > 0 &&
    filteredCanteens.length === 0 &&
    popularDishes.length === 0;

  const handleOpenCanteen = useCallback((canteenId: string) => {
    router.push(`/canteen/${canteenId}`);
  }, []);

  const handleBlockedDishPress = useCallback((dish: SampleMenuItem) => {
    const canteen = getCanteenById(dish.canteenId);
    const isCanteenClosed = canteen ? !canteen.isOpen : false;

    const title = isCanteenClosed
      ? `${canteen?.name ?? 'Canteen'} is closed`
      : `${dish.name} is unavailable`;

    const message = isCanteenClosed
      ? (canteen?.closedNotice ??
        `${canteen?.name ?? 'This canteen'} is currently closed (${formatOperatingHours(
          canteen ?? {}
        )}). Ordering is disabled.`)
      : (dish.unavailableReason ??
        `${dish.name} is currently unavailable right now.`);

    setBlockedFeedback(`${title}: ${message}`);

    if (Platform.OS !== 'web') {
      Alert.alert(title, message, [
        {
          text: 'View menu',
          onPress: () => handleOpenCanteen(dish.canteenId),
        },
        { text: 'OK', style: 'cancel' },
      ]);
    }
  }, [getCanteenById, handleOpenCanteen]);

  const handleAddPopularDish = useCallback(
    (dish: SampleMenuItem) => {
      const canteen = campusCanteenMap.get(dish.canteenId) ?? getCanteenById(dish.canteenId);
      if ((canteen && !canteen.isOpen) || !dish.isAvailable) {
        handleBlockedDishPress(dish);
        return;
      }
      setBlockedFeedback(null);
      addItem(dish);
    },
    [addItem, campusCanteenMap, handleBlockedDishPress]
  );

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  return (
    <View style={styles.screen}>
      {/* Flame-Red Curved Brand Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <View style={styles.headerDecorCircle} />
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.brandWordmark}>QuickBite</Text>
            <View style={styles.brandUnderline} />
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push('/cart')}
              style={({ pressed }) => [styles.bellButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`Open cart with ${totalItems} items`}>
              <AppIcon name="bag" size={20} color="#FAF9F4" />
              {totalItems > 0 && (
                <View style={styles.headerCartBadge}>
                  <Text style={styles.headerCartBadgeText}>{totalItems}</Text>
                </View>
              )}
            </Pressable>

            <Pressable
              onPress={() => router.push('/notifications' as Href)}
              style={({ pressed }) => [styles.bellButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={
                unreadCount > 0
                  ? `Notifications, ${unreadCount} unread`
                  : 'Notifications'
              }>
              <AppIcon name="bell" size={21} color="#FAF9F4" />
              {unreadCount > 0 && (
                <View style={styles.headerNotificationBadge}>
                  <Text style={styles.headerNotificationBadgeText}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: totalItems > 0 ? 104 : 28 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isCatalogLoading && campusCanteens.length > 0}
            onRefresh={() => void refreshCatalog()}
            tintColor={ColorTokens.brand.primary}
          />
        }
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {/* Campus Selector Pill */}
        <View style={styles.topMetaRow}>
          <Pressable
            onPress={() => setCampusModalVisible(true)}
            style={({ pressed }) => [styles.campusPill, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Selected campus ${selectedCampus.shortLabel}. Tap to switch.`}>
            <AppIcon name="location" size={16} color={ColorTokens.brand.primary} />
            <Text style={styles.campusPillText}>{selectedCampus.shortLabel}</Text>
            <AppIcon name="chevronDown" size={16} color={ColorTokens.brand.primary} />
          </Pressable>

          <View
            style={[
              styles.sampleChip,
              isLiveCatalog && styles.liveChip,
            ]}>
            {isLiveCatalog ? <View style={styles.liveDot} /> : null}
            <Text
              style={[
                styles.sampleChipText,
                isLiveCatalog && styles.liveChipText,
              ]}>
              {isLiveCatalog ? 'Live campus menu' : 'Sample data'}
            </Text>
          </View>
        </View>

        {catalogError ? (
          <View style={styles.catalogErrorBanner} accessibilityRole="alert">
            <AppIcon name="error" size={18} color="#991B1B" />
            <View style={styles.catalogErrorTextWrap}>
              <Text style={styles.catalogErrorTitle}>Unable to sync live catalog</Text>
              <Text style={styles.catalogErrorBody}>{catalogError}</Text>
            </View>
            <Pressable
              onPress={() => void refreshCatalog()}
              style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Retry loading catalog">
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Hero Headline */}
        <View style={styles.heroWrap}>
          <Text style={styles.heroTitle}>Beat the</Text>
          <View style={styles.heroUnderlineGroup}>
            <Text style={styles.heroTitle}>break rush.</Text>
            <View style={styles.heroCoralSwoop} />
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <AppIcon name="search" size={19} color={ColorTokens.text.secondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search for food or canteen"
            placeholderTextColor={ColorTokens.text.muted}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={handleClearSearch}
              hitSlop={8}
              style={({ pressed }) => [styles.clearSearchBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Clear search">
              <AppIcon name="close" size={16} color={ColorTokens.text.secondary} />
            </Pressable>
          )}
        </View>

        {isCatalogLoading && campusCanteens.length === 0 ? (
          <View style={styles.emptySearchBox}>
            <ActivityIndicator size="small" color={ColorTokens.brand.primary} />
            <Text style={styles.emptySearchTitle}>Loading campus canteens...</Text>
            <Text style={styles.emptySearchSub}>
              Fetching live menus and pickup estimates for {selectedCampus.shortLabel}.
            </Text>
          </View>
        ) : hasZeroSearchResults ? (
          <View style={styles.emptySearchBox}>
            <View style={styles.emptySearchIconCircle}>
              <AppIcon name="search" size={22} color={ColorTokens.brand.primary} />
            </View>
            <Text style={styles.emptySearchTitle}>No matching canteens or dishes</Text>
            <Text style={styles.emptySearchSub}>
              No results in {selectedCampus.shortLabel} for “{searchQuery.trim()}”.
            </Text>
            <Pressable
              onPress={handleClearSearch}
              style={({ pressed }) => [styles.emptyClearBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Clear search">
              <Text style={styles.emptyClearBtnText}>Clear search</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Featured Canteen Card */}
            {featuredCanteen ? (
              <Pressable
                onPress={() => handleOpenCanteen(featuredCanteen.id)}
                style={({ pressed }) => [
                  styles.featuredCard,
                  !featuredCanteen.isOpen && styles.featuredCardClosed,
                  pressed && styles.cardPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Open ${featuredCanteen.name} menu (${
                  featuredCanteen.isOpen ? 'Open' : 'Closed'
                })`}>
                <CanteenBanner
                  subtitle={`${featuredCanteen.campusLabel} • Campus Kitchen`}
                  height={152}
                  showBadge
                />
                <View
                  style={[
                    styles.featuredFooter,
                    !featuredCanteen.isOpen && styles.featuredFooterClosed,
                  ]}>
                  <View style={styles.featuredInfo}>
                    <View style={styles.featuredTitleRow}>
                      <Text style={styles.featuredName} numberOfLines={1}>
                        {featuredCanteen.name}
                      </Text>
                      <View
                        style={[
                          styles.statusPillOnDark,
                          featuredCanteen.isOpen
                            ? styles.statusPillOpen
                            : styles.statusPillClosed,
                        ]}>
                        <View
                          style={[
                            styles.statusDot,
                            {
                              backgroundColor: featuredCanteen.isOpen
                                ? ColorTokens.feedback.success
                                : ColorTokens.brand.highlightDeep,
                            },
                          ]}
                        />
                        <Text
                          style={[
                            styles.statusPillText,
                            featuredCanteen.isOpen
                              ? styles.statusPillTextOpen
                              : styles.statusPillTextClosed,
                          ]}>
                          {featuredCanteen.isOpen ? 'Open' : 'Closed'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.featuredMetaRow}>
                      {featuredCanteen.isOpen && (
                        <View style={styles.pickupPill}>
                          <AppIcon name="clock" size={13} color={ColorTokens.brand.primary} />
                          <Text style={styles.pickupPillText}>
                            ~{featuredCanteen.estimatedPickupMinutes} min est. pickup
                          </Text>
                        </View>
                      )}
                      <Text style={styles.featuredHoursText} numberOfLines={1}>
                        Hours: {formatOperatingHours(featuredCanteen)}
                      </Text>
                    </View>

                    {!featuredCanteen.isOpen && (
                      <Text style={styles.featuredClosedNotice} numberOfLines={2}>
                        {featuredCanteen.closedNotice ??
                          'Currently closed — menu is read-only.'}
                      </Text>
                    )}
                  </View>
                  <AppIcon name="chevronRight" size={22} color="#FAF9F4" />
                </View>
              </Pressable>
            ) : campusCanteens.length === 0 ? (
              <View style={styles.emptySearchBox}>
                <View style={styles.emptySearchIconCircle}>
                  <AppIcon name="storefront" size={24} color={ColorTokens.brand.primary} />
                </View>
                <Text style={styles.emptySearchTitle}>
                  ADCET Chougule&apos;s Cafe — Pilot Onboarding
                </Text>
                <Text style={styles.emptySearchSub}>
                  Only ADCET Chougule&apos;s Cafe is configured for the initial {selectedCampus.shortLabel} pilot and is awaiting verified menu items, prices, and hours before opening for live orders.
                </Text>
                <Pressable
                  onPress={() => void refreshCatalog()}
                  style={({ pressed }) => [styles.emptyClearBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Refresh campus catalog">
                  <Text style={styles.emptyClearBtnText}>Refresh Catalog</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.emptySearchBox}>
                <Text style={styles.emptySearchTitle}>No matching canteens or dishes</Text>
                <Text style={styles.emptySearchSub}>
                  Try clearing your search or switching campus.
                </Text>
                {trimmedQuery.length > 0 && (
                  <Pressable
                    onPress={handleClearSearch}
                    style={({ pressed }) => [styles.emptyClearBtn, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Clear search">
                    <Text style={styles.emptyClearBtnText}>Clear search</Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* Secondary Campus Canteens */}
            {secondaryCanteens.length > 0 && (
              <View style={styles.secondaryList}>
                {secondaryCanteens.map((canteen) => {
                  const isClosed = !canteen.isOpen;
                  return (
                    <Pressable
                      key={canteen.id}
                      onPress={() => handleOpenCanteen(canteen.id)}
                      style={({ pressed }) => [
                        styles.secondaryCard,
                        isClosed && styles.secondaryCardClosed,
                        pressed && styles.cardPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${canteen.name} menu (${
                        isClosed ? 'Closed' : 'Open'
                      })`}>
                      <View style={styles.secondaryLeft}>
                        <View
                          style={[
                            styles.secondaryIconBox,
                            isClosed && styles.secondaryIconBoxClosed,
                          ]}>
                          <AppIcon
                            name="storefront"
                            size={20}
                            color={
                              isClosed
                                ? ColorTokens.text.muted
                                : ColorTokens.brand.primary
                            }
                          />
                        </View>
                        <View style={styles.secondaryTextWrap}>
                          <View style={styles.secondaryTitleRow}>
                            <Text
                              style={[
                                styles.secondaryName,
                                isClosed && styles.secondaryNameClosed,
                              ]}
                              numberOfLines={1}>
                              {canteen.name}
                            </Text>
                            <View
                              style={[
                                styles.statusPill,
                                isClosed ? styles.statusPillClosed : styles.statusPillOpen,
                              ]}>
                              <View
                                style={[
                                  styles.statusDot,
                                  {
                                    backgroundColor: isClosed
                                      ? ColorTokens.brand.highlightDeep
                                      : ColorTokens.feedback.success,
                                  },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.statusPillText,
                                  isClosed
                                    ? styles.statusPillTextClosed
                                    : styles.statusPillTextOpen,
                                ]}>
                                {isClosed ? 'Closed' : 'Open'}
                              </Text>
                            </View>
                          </View>

                          <Text style={styles.secondarySub} numberOfLines={1}>
                            {canteen.tagline}
                            {!isClosed ? ` • ~${canteen.estimatedPickupMinutes} min est.` : ''}
                          </Text>

                          <View style={styles.hoursRow}>
                            <AppIcon
                              name="clock"
                              size={12}
                              color={ColorTokens.text.muted}
                            />
                            <Text style={styles.hoursText} numberOfLines={1}>
                              Hours: {formatOperatingHours(canteen)}
                            </Text>
                          </View>

                          {isClosed && (
                            <Text style={styles.closedNoticeText} numberOfLines={2}>
                              {canteen.closedNotice ??
                                'Currently closed — tap to browse read-only menu.'}
                            </Text>
                          )}
                        </View>
                      </View>
                      <AppIcon
                        name="chevronRight"
                        size={20}
                        color={isClosed ? ColorTokens.text.muted : ColorTokens.brand.primary}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Popular Near You */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                {trimmedQuery ? 'Matching dishes' : 'Popular near you'}
              </Text>
              <Text style={styles.sectionHint}>Quick add</Text>
            </View>

            {blockedFeedback && (
              <View style={styles.blockedFeedbackBanner}>
                <AppIcon name="error" size={16} color={ColorTokens.brand.highlightDeep} />
                <Text style={styles.blockedFeedbackText}>{blockedFeedback}</Text>
                <Pressable
                  onPress={() => setBlockedFeedback(null)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss notice">
                  <AppIcon name="close" size={15} color={ColorTokens.brand.highlightDeep} />
                </Pressable>
              </View>
            )}

            {popularDishes.length > 0 ? (
              <ScrollView
                horizontal
                nestedScrollEnabled
                decelerationRate="fast"
                showsHorizontalScrollIndicator={false}
                style={styles.popularScroll}
                contentContainerStyle={styles.popularRow}>
                {popularDishes.map((dish) => {
                  const dishCanteen = campusCanteenMap.get(dish.canteenId);
                  const isCanteenClosed = dishCanteen ? !dishCanteen.isOpen : false;
                  return (
                    <PopularDishCard
                      key={dish.id}
                      dish={dish}
                      qty={getItemQuantity(dish.id)}
                      cardWidth={popularCardWidth}
                      isCanteenClosed={isCanteenClosed}
                      onOpenCanteen={handleOpenCanteen}
                      onAddDish={handleAddPopularDish}
                      onBlockedPress={handleBlockedDishPress}
                    />
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.emptySearchBox}>
                <Text style={styles.emptySearchSub}>
                  {trimmedQuery
                    ? `No dishes match “${searchQuery.trim()}”.`
                    : 'No dishes available in this campus yet.'}
                </Text>
              </View>
            )}
          </>
        )}

        <Text style={styles.disclaimerText}>
          {isLiveCatalog
            ? 'Live campus canteen menus • Online Cashfree payments pilot'
            : 'Sample campus catalog & estimated pickup times for dev preview only.'}
        </Text>
      </ScrollView>

      <FloatingCartBar bottomOffset={12} />

      {/* Campus Picker Modal */}
      <Modal
        visible={campusModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCampusModalVisible(false)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCampusModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select campus</Text>
              <Pressable onPress={() => setCampusModalVisible(false)} hitSlop={8}>
                <AppIcon name="close" size={20} color={ColorTokens.brand.textPrimary} />
              </Pressable>
            </View>
            {getActiveCampuses().map((campus) => {
              const isSelected = campus.id === selectedCampusId;
              return (
                <Pressable
                  key={campus.id}
                  onPress={() => {
                    setSelectedCampusId(campus.id);
                    setCampusModalVisible(false);
                  }}
                  style={[
                    styles.campusOption,
                    isSelected && styles.campusOptionSelected,
                  ]}>
                  <View style={styles.campusOptionText}>
                    <Text style={styles.campusOptionTitle}>{campus.shortLabel}</Text>
                    <Text style={styles.campusOptionSub}>
                      {campus.name} • {campus.city}
                    </Text>
                  </View>
                  {isSelected && (
                    <View style={styles.selectedTag}>
                      <Text style={styles.selectedTagText}>Active</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
  },
  header: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
    position: 'relative',
  },
  headerDecorCircle: {
    position: 'absolute',
    right: -30,
    top: -20,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 232, 230, 0.12)',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandWordmark: {
    color: '#FAF9F4',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandUnderline: {
    height: 3.5,
    width: 68,
    borderRadius: 99,
    backgroundColor: ColorTokens.brand.highlight,
    marginTop: 2,
    marginLeft: 18,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    position: 'relative',
  },
  headerCartBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: ColorTokens.brand.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  headerCartBadgeText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 10,
    fontWeight: '800',
  },
  headerNotificationBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: ColorTokens.brand.highlight,
    borderWidth: 1.5,
    borderColor: ColorTokens.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  headerNotificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  campusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ColorTokens.brand.accentSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.md,
  },
  campusPillText: {
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  sampleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  liveChip: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderColor: ColorTokens.brand.accentBorder,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: ColorTokens.feedback.success,
  },
  sampleChipText: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  liveChipText: {
    color: ColorTokens.brand.primaryDark,
    fontWeight: '700',
  },
  catalogErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: Radii.md,
    padding: 12,
    marginBottom: 14,
  },
  catalogErrorTextWrap: {
    flex: 1,
    gap: 2,
  },
  catalogErrorTitle: {
    color: '#991B1B',
    fontSize: 13,
    fontWeight: '800',
  },
  catalogErrorBody: {
    color: '#7F1D1D',
    fontSize: 12,
    lineHeight: 16,
  },
  retryBtn: {
    backgroundColor: '#991B1B',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.sm,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  heroWrap: {
    marginBottom: 16,
  },
  heroTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  heroUnderlineGroup: {
    alignSelf: 'flex-start',
  },
  heroCoralSwoop: {
    height: 4,
    width: 118,
    backgroundColor: ColorTokens.brand.highlightDeep,
    borderRadius: 99,
    marginTop: 2,
    alignSelf: 'flex-end',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
    marginBottom: 18,
  },
  searchInput: {
    flex: 1,
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    paddingVertical: 0,
  },
  clearSearchBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: ColorTokens.surface.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredCard: {
    borderRadius: Radii.lg,
    overflow: 'hidden',
    backgroundColor: ColorTokens.brand.primary,
    shadowColor: ColorTokens.brand.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 4,
    marginBottom: 14,
  },
  featuredCardClosed: {
    opacity: 0.78,
    backgroundColor: '#3D3534',
  },
  featuredFooter: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  featuredFooterClosed: {
    backgroundColor: '#3D3534',
  },
  featuredInfo: {
    gap: 6,
    flex: 1,
  },
  featuredTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  featuredName: {
    color: '#FAF9F4',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
    flex: 1,
  },
  featuredMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  featuredHoursText: {
    color: 'rgba(250, 249, 244, 0.86)',
    fontSize: 12,
    fontWeight: '600',
  },
  featuredClosedNotice: {
    color: '#FDE8E4',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  pickupPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  pickupPillText: {
    color: ColorTokens.brand.primaryDark,
    fontSize: 12,
    fontWeight: '700',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  statusPillOnDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusPillOpen: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  statusPillClosed: {
    backgroundColor: '#FCECE9',
    borderColor: '#F7C6BE',
  },
  statusDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  statusPillTextOpen: {
    color: '#065F46',
  },
  statusPillTextClosed: {
    color: ColorTokens.brand.highlightDeep,
  },
  secondaryList: {
    gap: 10,
    marginBottom: 18,
  },
  secondaryCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  secondaryCardClosed: {
    backgroundColor: ColorTokens.surface.cardElevated,
    opacity: 0.76,
  },
  secondaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  secondaryIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryIconBoxClosed: {
    backgroundColor: ColorTokens.surface.divider,
  },
  secondaryTextWrap: {
    flex: 1,
    gap: 3,
  },
  secondaryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  secondaryName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  secondaryNameClosed: {
    color: ColorTokens.text.secondary,
  },
  secondarySub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
  },
  hoursRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  hoursText: {
    color: ColorTokens.text.muted,
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  closedNoticeText: {
    color: ColorTokens.brand.highlightDeep,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 15,
    marginTop: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 12,
  },
  sectionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sectionHint: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  popularScroll: {
    marginHorizontal: -18,
  },
  popularRow: {
    paddingHorizontal: 18,
    paddingRight: 22,
    paddingBottom: 4,
    gap: 12,
  },
  dishCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    padding: 8,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    shadowColor: ColorTokens.brand.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  dishCardMuted: {
    backgroundColor: ColorTokens.surface.cardElevated,
    opacity: 0.84,
  },
  dishBody: {
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 4,
  },
  dishName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  dishNameMuted: {
    color: ColorTokens.text.muted,
  },
  dishBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  dishPrice: {
    color: ColorTokens.brand.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  quickAddBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAddBtnActive: {
    backgroundColor: ColorTokens.brand.primary,
  },
  quickAddCount: {
    color: '#FAF9F4',
    fontSize: 13,
    fontWeight: '800',
  },
  blockedDishBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: '#FCECE9',
    borderWidth: 1,
    borderColor: '#F7C6BE',
  },
  blockedDishBtnText: {
    color: ColorTokens.brand.highlightDeep,
    fontSize: 11,
    fontWeight: '700',
  },
  blockedFeedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FCECE9',
    borderWidth: 1,
    borderColor: '#F7C6BE',
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  blockedFeedbackText: {
    flex: 1,
    color: ColorTokens.brand.highlightDeep,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  emptySearchBox: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 20,
    alignItems: 'center',
    marginBottom: 14,
    gap: 6,
  },
  emptySearchIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptySearchTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  emptySearchSub: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyClearBtn: {
    marginTop: 6,
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: Radii.md,
  },
  emptyClearBtnText: {
    color: '#FAF9F4',
    fontSize: 13,
    fontWeight: '700',
  },
  disclaimerText: {
    marginTop: 18,
    color: ColorTokens.text.muted,
    fontSize: 11.5,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.82,
  },
  cardPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 27, 26, 0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: ColorTokens.brand.background,
    borderRadius: Radii.lg,
    padding: 18,
    gap: 10,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  modalTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  campusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
  },
  campusOptionSelected: {
    borderColor: ColorTokens.brand.primary,
    backgroundColor: ColorTokens.brand.accentSoft,
  },
  campusOptionText: {
    flex: 1,
    paddingRight: 8,
  },
  campusOptionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  campusOptionSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    marginTop: 2,
  },
  selectedTag: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  selectedTagText: {
    color: '#FAF9F4',
    fontSize: 11.5,
    fontWeight: '700',
  },
});

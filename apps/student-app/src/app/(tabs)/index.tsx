import { router } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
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
import { ColorTokens, Radii } from '@/constants/theme';
import {
  formatRupeesFromPaise,
  getActiveCampuses,
  getCampusById,
  getCanteensForCampus,
  SAMPLE_MENU_ITEMS,
  type SampleMenuItem,
} from '@/data/sample-catalog';
import { useCart } from '@/state/cart-context';

interface PopularDishCardProps {
  dish: SampleMenuItem;
  qty: number;
  cardWidth: number;
  onOpenCanteen: (canteenId: string) => void;
  onAddDish: (dish: SampleMenuItem) => void;
}

const PopularDishCard = memo(function PopularDishCard({
  dish,
  qty,
  cardWidth,
  onOpenCanteen,
  onAddDish,
}: PopularDishCardProps) {
  const imageWidth = cardWidth - 16;
  const imageHeight = Math.round(imageWidth * 0.78);

  return (
    <Pressable
      onPress={() => onOpenCanteen(dish.canteenId)}
      style={({ pressed }) => [
        styles.dishCard,
        { width: cardWidth },
        pressed && styles.cardPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${dish.name}, ${formatRupeesFromPaise(dish.pricePaise)}`}>
      <FoodThumbnail
        variant={dish.visualVariant}
        isVeg={dish.isVeg}
        width={imageWidth}
        height={imageHeight}
        borderRadius={12}
      />
      <View style={styles.dishBody}>
        <Text style={styles.dishName} numberOfLines={1}>
          {dish.name}
        </Text>
        <View style={styles.dishBottomRow}>
          <Text style={styles.dishPrice}>{formatRupeesFromPaise(dish.pricePaise)}</Text>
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
  } = useCart();

  const [searchQuery, setSearchQuery] = useState('');
  const [campusModalVisible, setCampusModalVisible] = useState(false);
  const [showSampleNotice, setShowSampleNotice] = useState(false);

  const popularCardWidth = useMemo(
    () => Math.min(172, Math.max(146, Math.round((windowWidth - 36 - 12) * 0.45))),
    [windowWidth]
  );

  const selectedCampus = getCampusById(selectedCampusId);
  const campusCanteens = useMemo(
    () => getCanteensForCampus(selectedCampusId),
    [selectedCampusId]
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
      const dishMatch = SAMPLE_MENU_ITEMS.some(
        (item) =>
          item.canteenId === canteen.id &&
          item.name.toLowerCase().includes(trimmedQuery)
      );
      return canteenMatch || dishMatch;
    });
  }, [campusCanteens, trimmedQuery]);

  const popularDishes = useMemo<SampleMenuItem[]>(() => {
    const campusDishes = SAMPLE_MENU_ITEMS.filter((item) =>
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
    return popular.length > 0 ? popular : campusDishes.slice(0, 4);
  }, [campusCanteenIds, trimmedQuery]);

  const featuredCanteen = filteredCanteens[0];
  const secondaryCanteens = filteredCanteens.slice(1);

  const handleOpenCanteen = useCallback((canteenId: string) => {
    router.push(`/canteen/${canteenId}`);
  }, []);

  return (
    <View style={styles.screen}>
      {/* Deep Teal Curved Brand Header */}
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
              onPress={() => setShowSampleNotice((prev) => !prev)}
              style={({ pressed }) => [styles.bellButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Notifications">
              <AppIcon name="bell" size={21} color="#FAF9F4" />
            </Pressable>
          </View>
        </View>
      </View>

      {showSampleNotice && (
        <View style={styles.noticeBanner}>
          <Text style={styles.noticeText}>
            Sample preview: live order alerts will appear here once backend sync is connected.
          </Text>
          <Pressable onPress={() => setShowSampleNotice(false)} hitSlop={8}>
            <AppIcon name="close" size={16} color={ColorTokens.brand.primary} />
          </Pressable>
        </View>
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: totalItems > 0 ? 104 : 28 },
        ]}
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

          <View style={styles.sampleChip}>
            <Text style={styles.sampleChipText}>Sample data</Text>
          </View>
        </View>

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
              onPress={() => setSearchQuery('')}
              hitSlop={8}
              accessibilityLabel="Clear search">
              <AppIcon name="close" size={18} color={ColorTokens.text.secondary} />
            </Pressable>
          )}
        </View>

        {/* Featured Canteen Card */}
        {featuredCanteen ? (
          <Pressable
            onPress={() => handleOpenCanteen(featuredCanteen.id)}
            style={({ pressed }) => [styles.featuredCard, pressed && styles.cardPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Open ${featuredCanteen.name} menu`}>
            <CanteenBanner
              subtitle={`${featuredCanteen.campusLabel} • Sample Kitchen`}
              height={152}
              showBadge
            />
            <View style={styles.featuredFooter}>
              <View style={styles.featuredInfo}>
                <Text style={styles.featuredName}>{featuredCanteen.name}</Text>
                <View style={styles.pickupPill}>
                  <AppIcon name="clock" size={13} color={ColorTokens.brand.primary} />
                  <Text style={styles.pickupPillText}>
                    ~{featuredCanteen.estimatedPickupMinutes} min est. pickup
                  </Text>
                </View>
              </View>
              <AppIcon name="chevronRight" size={22} color="#FAF9F4" />
            </View>
          </Pressable>
        ) : (
          <View style={styles.emptySearchBox}>
            <Text style={styles.emptySearchTitle}>No matching canteens</Text>
            <Text style={styles.emptySearchSub}>
              Try clearing your search or switching campus.
            </Text>
          </View>
        )}

        {/* Secondary Campus Canteens */}
        {secondaryCanteens.length > 0 && (
          <View style={styles.secondaryList}>
            {secondaryCanteens.map((canteen) => (
              <Pressable
                key={canteen.id}
                onPress={() => handleOpenCanteen(canteen.id)}
                style={({ pressed }) => [styles.secondaryCard, pressed && styles.cardPressed]}>
                <View style={styles.secondaryLeft}>
                  <View style={styles.secondaryIconBox}>
                    <AppIcon name="storefront" size={20} color={ColorTokens.brand.primary} />
                  </View>
                  <View style={styles.secondaryTextWrap}>
                    <Text style={styles.secondaryName}>{canteen.name}</Text>
                    <Text style={styles.secondarySub} numberOfLines={1}>
                      {canteen.tagline} • ~{canteen.estimatedPickupMinutes} min est.
                    </Text>
                  </View>
                </View>
                <AppIcon name="chevronRight" size={20} color={ColorTokens.brand.primary} />
              </Pressable>
            ))}
          </View>
        )}

        {/* Popular Near You */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {trimmedQuery ? 'Matching dishes' : 'Popular near you'}
          </Text>
          <Text style={styles.sectionHint}>Quick add</Text>
        </View>

        {popularDishes.length > 0 ? (
          <ScrollView
            horizontal
            nestedScrollEnabled
            decelerationRate="fast"
            showsHorizontalScrollIndicator={false}
            style={styles.popularScroll}
            contentContainerStyle={styles.popularRow}>
            {popularDishes.map((dish) => (
              <PopularDishCard
                key={dish.id}
                dish={dish}
                qty={getItemQuantity(dish.id)}
                cardWidth={popularCardWidth}
                onOpenCanteen={handleOpenCanteen}
                onAddDish={addItem}
              />
            ))}
          </ScrollView>
        ) : (
          <View style={styles.emptySearchBox}>
            <Text style={styles.emptySearchSub}>No sample dishes match “{searchQuery}”.</Text>
          </View>
        )}

        <Text style={styles.disclaimerText}>
          Sample campus catalog & estimated pickup times for preview only.
        </Text>
      </ScrollView>

      <FloatingCartBar bottomOffset={12} />

      {/* Sample Campus Picker Modal */}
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
              <Text style={styles.modalTitle}>Select sample campus</Text>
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
    backgroundColor: 'rgba(185, 245, 208, 0.08)',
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
    backgroundColor: ColorTokens.brand.accent,
    borderWidth: 1.5,
    borderColor: ColorTokens.brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  headerCartBadgeText: {
    color: ColorTokens.brand.primary,
    fontSize: 10,
    fontWeight: '800',
  },
  noticeBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  noticeText: {
    flex: 1,
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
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
    backgroundColor: ColorTokens.surface.cardElevated,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  sampleChipText: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '600',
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
  featuredFooter: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  featuredInfo: {
    gap: 6,
    flex: 1,
  },
  featuredName: {
    color: '#FAF9F4',
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  pickupPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ColorTokens.brand.accent,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  pickupPillText: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '700',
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
  secondaryTextWrap: {
    flex: 1,
  },
  secondaryName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  secondarySub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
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
  dishBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  emptySearchBox: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    alignItems: 'center',
    marginBottom: 14,
  },
  emptySearchTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySearchSub: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
    textAlign: 'center',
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
    backgroundColor: 'rgba(7, 59, 58, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: ColorTokens.brand.background,
    borderRadius: Radii.lg,
    padding: 18,
    gap: 10,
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

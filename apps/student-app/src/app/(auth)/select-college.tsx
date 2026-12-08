import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import {
  AuthHeader,
  CollegeSelectionCard,
  PrimaryAuthButton,
} from '@/components/auth';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';
import type { SampleCampus } from '@/data/sample-catalog';
import { useAuth } from '@/state/auth-context';
import { useCart } from '@/state/cart-context';

export default function SelectCollegeScreen() {
  const insets = useSafeAreaInsets();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { selectedCollegeId, setSelectedCollegeId } = useAuth();
  const {
    campuses,
    isCatalogLoading,
    catalogError,
    isLiveCatalog,
    refreshCatalog,
    setSelectedCampusId,
  } = useCart();

  const [searchQuery, setSearchQuery] = useState('');
  const [pendingCollegeId, setPendingCollegeId] = useState<string | null>(
    selectedCollegeId ?? null
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredCampuses = useMemo(() => {
    if (!trimmedQuery) return campuses;
    return campuses.filter(
      (campus) =>
        campus.name.toLowerCase().includes(trimmedQuery) ||
        campus.shortLabel.toLowerCase().includes(trimmedQuery) ||
        campus.city.toLowerCase().includes(trimmedQuery)
    );
  }, [campuses, trimmedQuery]);

  const selectedCampus = useMemo(
    () =>
      campuses.find(
        (campus) => campus.id === pendingCollegeId && campus.isActive
      ) ?? null,
    [campuses, pendingCollegeId]
  );

  const handleBackPress = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (next === 'home') {
      router.replace('/(tabs)' as Href);
      return;
    }
    router.replace('/(auth)/welcome' as Href);
  };

  const handleSelectCampus = (campus: SampleCampus) => {
    if (!campus.isActive) return;
    setPendingCollegeId(campus.id);
  };

  const handleContinue = () => {
    if (!selectedCampus) return;

    setSelectedCollegeId(selectedCampus.id);
    setSelectedCampusId(selectedCampus.id);

    if (next === 'home') {
      router.replace('/(tabs)' as Href);
      return;
    }

    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(auth)/register' as Href);
  };

  return (
    <View style={styles.screen}>
      <AuthHeader
        title="Select Your College"
        subtitle="Choose an active campus to browse canteens"
        onBackPress={handleBackPress}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={styles.searchBar}>
            <AppIcon
              name="search"
              size={19}
              color={ColorTokens.text.secondary}
            />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search college, campus, or city"
              placeholderTextColor={ColorTokens.text.muted}
              style={styles.searchInput}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search colleges by name, campus, or city"
            />
            {searchQuery.length > 0 && (
              <Pressable
                onPress={() => setSearchQuery('')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear search">
                <AppIcon
                  name="close"
                  size={18}
                  color={ColorTokens.text.secondary}
                />
              </Pressable>
            )}
          </View>

          <View style={styles.noticeBanner}>
            <AppIcon
              name="school"
              size={16}
              color={ColorTokens.brand.primary}
            />
            <Text style={styles.noticeText}>
              {isLiveCatalog
                ? (() => {
                    const count = campuses.filter((c) => c.isActive).length;
                    return `${count} active Maharashtra campus${count === 1 ? '' : 'es'} available`;
                  })()
                : 'Developer preview campus list'}
            </Text>
          </View>

          {catalogError ? (
            <View style={styles.errorBox} accessibilityRole="alert">
              <AppIcon name="error" size={20} color="#991B1B" />
              <Text style={styles.errorTitle}>Could not load campuses</Text>
              <Text style={styles.errorText}>{catalogError}</Text>
              <PrimaryAuthButton
                title="Retry"
                variant="secondary"
                onPress={() => void refreshCatalog()}
              />
            </View>
          ) : isCatalogLoading && campuses.length === 0 ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={ColorTokens.brand.primary} />
              <Text style={styles.loadingText}>Loading campuses...</Text>
            </View>
          ) : filteredCampuses.length > 0 ? (
            <View style={styles.list}>
              {filteredCampuses.map((campus) => (
                <CollegeSelectionCard
                  key={campus.id}
                  campus={campus}
                  selected={pendingCollegeId === campus.id}
                  onSelect={handleSelectCampus}
                />
              ))}
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconBox}>
                <AppIcon
                  name="search"
                  size={24}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <Text style={styles.emptyTitle}>No matching campuses</Text>
              <Text style={styles.emptySubtitle}>
                {trimmedQuery
                  ? `No colleges matched "${searchQuery.trim()}". Try another college name, campus label, or city.`
                  : 'No campuses are currently listed.'}
              </Text>
              {trimmedQuery ? (
                <View style={styles.emptyAction}>
                  <PrimaryAuthButton
                    title="Clear search"
                    variant="secondary"
                    onPress={() => setSearchQuery('')}
                  />
                </View>
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom + 12, 20) },
        ]}>
        <View style={styles.footerInner}>
          {selectedCampus ? (
            <Text style={styles.selectedHint} numberOfLines={1}>
              Selected: {selectedCampus.name}
            </Text>
          ) : (
            <Text style={styles.unselectedHint}>
              Tap an active campus above to continue
            </Text>
          )}
          <PrimaryAuthButton
            title="Continue"
            onPress={handleContinue}
            disabled={!selectedCampus}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: 14,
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
  },
  searchInput: {
    flex: 1,
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    paddingVertical: 0,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ColorTokens.brand.accentSoft,
    borderWidth: 1,
    borderColor: ColorTokens.brand.accentBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: {
    flex: 1,
    color: ColorTokens.brand.primaryDark,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  loadingBox: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  errorBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  errorTitle: {
    color: '#991B1B',
    fontSize: 15,
    fontWeight: '800',
  },
  errorText: {
    color: '#7F1D1D',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 4,
  },
  list: {
    gap: 10,
  },
  emptyBox: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  emptyIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  emptySubtitle: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  emptyAction: {
    width: '100%',
    marginTop: 6,
  },
  footer: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderTopWidth: 1,
    borderTopColor: ColorTokens.surface.divider,
    paddingHorizontal: 20,
    paddingTop: 12,
    alignItems: 'center',
  },
  footerInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: 10,
  },
  selectedHint: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  unselectedHint: {
    color: ColorTokens.text.muted,
    fontSize: 12.5,
    fontWeight: '500',
    textAlign: 'center',
  },
});

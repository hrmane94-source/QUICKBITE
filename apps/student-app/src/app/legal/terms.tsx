import { type Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';

interface TermsSection {
  title: string;
  body: string;
}

const TERMS_SECTIONS: TermsSection[] = [
  {
    title: '1. Campus Pilot Scope (Prototype)',
    body: 'QuickBite is a student canteen pre-ordering prototype designed for participating Maharashtra college campuses. All campus listings, menus, wait times, and order flows currently displayed are sample data for UI preview and testing.',
  },
  {
    title: '2. Single-Canteen Cart Behavior',
    body: 'Each QuickBite order is scoped to a single canteen counter at a time. You cannot mix items from different canteens in one cart, and closed canteens cannot accept new orders.',
  },
  {
    title: '3. Pre-Preparation Cancellation Eligibility',
    body: 'Orders may be cancelled in-app only while their status is Placed or Accepted. Once a canteen transitions an order to Preparing, Ready for Pickup, or Completed, cancellation is locked. Canteens may mark an order Rejected only prior to acceptance.',
  },
  {
    title: '4. Sample Pricing & Prototype Disclaimer',
    body: 'Item prices, packaging or service charges, pickup payment choices, and digital tokens shown in this build are simulated in local session memory. No real payment is processed, no bank or UPI transaction occurs, and no real food order is transmitted to any canteen.',
  },
  {
    title: '5. Planned Review Before Live Transactions',
    body: 'Before real campus pilot transactions begin in milestone S5, these draft terms—together with campus-specific refund rules, payment partner terms, and institutional approvals—will undergo full legal and administrative review.',
  },
];

export default function DraftTermsScreen() {
  const insets = useSafeAreaInsets();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile' as Href);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 8, 18) }]}>
        <View style={styles.decorCircle} pointerEvents="none" />

        <View style={styles.headerTopRow}>
          <Pressable
            onPress={handleBack}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <AppIcon name="back" size={20} color="#FAF9F4" />
          </Pressable>

          <View style={styles.headerBadge}>
            <Text style={styles.headerBadgeText}>Draft Legal</Text>
          </View>
        </View>

        <Text style={styles.headerTitle}>Terms of Service</Text>
        <Text style={styles.headerSubtitle}>
          QuickBite Student Ordering Prototype — Pre-Launch Draft
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 28, 36) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          <View style={styles.draftBanner} accessibilityRole="text">
            <View style={styles.draftBannerIcon}>
              <AppIcon
                name="error"
                size={18}
                color={ColorTokens.brand.highlightDeep}
              />
            </View>
            <View style={styles.draftBannerTextWrap}>
              <Text style={styles.draftBannerTitle}>
                Draft — Pending Review & S5 Backend Integration
              </Text>
              <Text style={styles.draftBannerSub}>
                These terms are an early prototype draft and do not govern live
                financial transactions.
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            {TERMS_SECTIONS.map((section, idx) => (
              <View
                key={section.title}
                style={[
                  styles.sectionBlock,
                  idx < TERMS_SECTIONS.length - 1 && styles.sectionDivider,
                ]}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.sectionBody}>{section.body}</Text>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => router.replace('/legal/privacy' as Href)}
            style={({ pressed }) => [styles.switchLinkCard, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Read Privacy Policy (Draft)">
            <AppIcon name="shield" size={18} color={ColorTokens.brand.primary} />
            <Text style={styles.switchLinkText}>Read Privacy Policy (Draft)</Text>
            <AppIcon
              name="chevronRight"
              size={18}
              color={ColorTokens.brand.primary}
            />
          </Pressable>
        </View>
      </ScrollView>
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
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    overflow: 'hidden',
    position: 'relative',
  },
  decorCircle: {
    position: 'absolute',
    right: -36,
    top: -24,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(185, 245, 208, 0.08)',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadge: {
    backgroundColor: 'rgba(185, 245, 208, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(185, 245, 208, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  headerBadgeText: {
    color: ColorTokens.brand.accent,
    fontSize: 11,
    fontWeight: '700',
  },
  headerTitle: {
    color: '#FAF9F4',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    color: ColorTokens.brand.accent,
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    marginTop: 4,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  container: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 14,
  },
  draftBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#FFF4ED',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: '#FED7AA',
    padding: 14,
  },
  draftBannerIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftBannerTextWrap: {
    flex: 1,
    gap: 3,
  },
  draftBannerTitle: {
    color: '#9A3412',
    fontSize: 13.5,
    fontWeight: '800',
    lineHeight: 18,
  },
  draftBannerSub: {
    color: '#7C2D12',
    fontSize: 12.5,
    lineHeight: 18,
  },
  card: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    overflow: 'hidden',
  },
  sectionBlock: {
    padding: 16,
    gap: 6,
  },
  sectionDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  sectionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  sectionBody: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 20,
  },
  switchLinkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 14,
  },
  switchLinkText: {
    flex: 1,
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.84,
  },
});

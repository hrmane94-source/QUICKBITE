import { type Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';

interface PrivacySection {
  title: string;
  body: string;
}

const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    title: '1. What Is NOT Active in This Prototype',
    body: 'QuickBite is currently running as an offline UI prototype. There is no active Supabase Auth account, no session token is created, no server database stores your inputs, and no remote analytics, crash telemetry, or ad tracking SDKs are active.',
  },
  {
    title: '2. Local Session-Only Behavior',
    body: 'Sample campus selection, cart items, and simulated orders stay in local memory for your active session only. Information typed into auth preview forms is validated locally and is not transmitted or persisted.',
  },
  {
    title: '3. What Data Usage Is Planned for S5',
    body: 'When Supabase Authentication and backend ordering connect in milestone S5, QuickBite plans to collect only the minimum student details required for campus canteen pickup: your full name, college or personal email address, selected college campus, and order/pickup token records.',
  },
  {
    title: '4. No Government IDs or Unnecessary Records',
    body: 'QuickBite does not ask for Aadhaar numbers, PAN details, or government-issued identity documents.',
  },
  {
    title: '5. Pre-Launch Review & Data Controls',
    body: 'Automated account export, self-service deletion pipelines, retention schedules, and formal privacy/compliance review are not yet active in this prototype and are scheduled to be built and reviewed prior to S5 pilot launch.',
  },
];

export default function DraftPrivacyScreen() {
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

        <Text style={styles.headerTitle}>Privacy Policy</Text>
        <Text style={styles.headerSubtitle}>
          QuickBite Data Minimization Notice — Pre-Launch Draft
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
                No server storage, user accounts, or remote telemetry are active
                in this prototype.
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            {PRIVACY_SECTIONS.map((section, idx) => (
              <View
                key={section.title}
                style={[
                  styles.sectionBlock,
                  idx < PRIVACY_SECTIONS.length - 1 && styles.sectionDivider,
                ]}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.sectionBody}>{section.body}</Text>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => router.replace('/legal/terms' as Href)}
            style={({ pressed }) => [styles.switchLinkCard, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Read Terms of Service (Draft)">
            <AppIcon name="receipt" size={18} color={ColorTokens.brand.primary} />
            <Text style={styles.switchLinkText}>Read Terms of Service (Draft)</Text>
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

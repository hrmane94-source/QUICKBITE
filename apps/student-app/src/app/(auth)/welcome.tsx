import { router } from 'expo-router';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { PrimaryAuthButton } from '@/components/auth';
import { ColorTokens, MaxContentWidth, Radii } from '@/constants/theme';

type LegalDocKey = 'terms' | 'privacy';

const LEGAL_COPY: Record<
  LegalDocKey,
  { title: string; subtitle: string; body: string[] }
> = {
  terms: {
    title: 'Terms of Service',
    subtitle: 'QuickBite Student Ordering Prototype',
    body: [
      'QuickBite helps Maharashtra college students pre-order meals and snacks from participating campus canteens to reduce counter queues during short lecture breaks.',
      'Orders are confirmed only after payment verification and canteen acceptance. Pickup tokens are single-use digital receipts tied to your order.',
      'Full legal terms and campus-specific refund policies will be finalized prior to live production launch.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Data Minimization & Campus Privacy',
    body: [
      'QuickBite collects only the minimum details needed for campus canteen ordering: your name, email address, and selected college campus.',
      'QuickBite does not collect Aadhaar numbers, government IDs, or unnecessary personal records.',
      'Authentication and persistent student profiles are scheduled for Supabase Auth integration in milestone S5; no account data is stored in this UI prototype.',
    ],
  },
};

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const [legalDoc, setLegalDoc] = useState<LegalDocKey | null>(null);

  const activeDoc = legalDoc ? LEGAL_COPY[legalDoc] : null;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View
          style={[
            styles.heroPanel,
            { paddingTop: Math.max(insets.top + 20, 36) },
          ]}>
          <View style={styles.heroDecorTop} pointerEvents="none" />
          <View style={styles.heroDecorBottom} pointerEvents="none" />

          <View style={styles.heroInner}>
            <View style={styles.campusBadge}>
              <AppIcon
                name="school"
                size={15}
                color={ColorTokens.brand.accent}
              />
              <Text style={styles.campusBadgeText}>
                Maharashtra Campus Canteens
              </Text>
            </View>

            <View style={styles.brandRow}>
              <View style={styles.brandIconTile}>
                <AppIcon
                  name="storefront"
                  size={24}
                  color={ColorTokens.brand.primary}
                />
              </View>
              <View>
                <Text style={styles.wordmark}>QuickBite</Text>
                <View style={styles.coralUnderline} />
              </View>
            </View>

            <Text style={styles.tagline}>
              Skip the queue. Enjoy your break.
            </Text>

            <View style={styles.heroPills}>
              <View style={styles.heroPill}>
                <AppIcon
                  name="clock"
                  size={13}
                  color={ColorTokens.brand.accent}
                />
                <Text style={styles.heroPillText}>Pre-order between lectures</Text>
              </View>
              <View style={styles.heroPill}>
                <AppIcon
                  name="ticket"
                  size={13}
                  color={ColorTokens.brand.accent}
                />
                <Text style={styles.heroPillText}>Digital pickup tokens</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.bodyContainer}>
          <View style={styles.introCard}>
            <Text style={styles.introHeading}>
              Fresh campus meals, ready when you reach the counter
            </Text>
            <Text style={styles.introDescription}>
              Browse your campus canteen menu before the bell rings, place your
              order ahead of the rush, and collect your food using a live
              digital pickup token—no waiting in long queues between lectures.
            </Text>
          </View>

          <View style={styles.actionsGroup}>
            <PrimaryAuthButton
              title="Sign In"
              onPress={() => router.push('/(auth)/login')}
              accessibilityLabel="Sign in to QuickBite"
            />
            <PrimaryAuthButton
              title="Create Account"
              variant="secondary"
              onPress={() => router.push('/(auth)/register')}
              accessibilityLabel="Create a new QuickBite account"
            />
          </View>

          <Pressable
            onPress={() => router.push('/(auth)/select-college')}
            style={({ pressed }) => [
              styles.sampleCollegeLink,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Preview Select College onboarding screen">
            <AppIcon
              name="school"
              size={16}
              color={ColorTokens.brand.primary}
            />
            <Text style={styles.sampleCollegeLinkText}>
              Select College (Sample)
            </Text>
            <AppIcon
              name="chevronRight"
              size={16}
              color={ColorTokens.brand.primary}
            />
          </Pressable>

          <View style={styles.legalRow}>
            <Text style={styles.legalPrefix}>By continuing, you agree to our </Text>
            <Pressable
              onPress={() => setLegalDoc('terms')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Read Terms of Service">
              <Text style={styles.legalLink}>Terms of Service</Text>
            </Pressable>
            <Text style={styles.legalPrefix}> and </Text>
            <Pressable
              onPress={() => setLegalDoc('privacy')}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Read Privacy Policy">
              <Text style={styles.legalLink}>Privacy Policy</Text>
            </Pressable>
            <Text style={styles.legalPrefix}>.</Text>
          </View>

          {__DEV__ && (
            <View style={styles.devCard}>
              <Text style={styles.devLabel}>Developer Preview</Text>
              <Pressable
                onPress={() => router.replace('/(tabs)')}
                style={({ pressed }) => [
                  styles.devLinkButton,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Preview Sample App in Dev Mode">
                <Text style={styles.devLinkText}>
                  Preview Sample App (Dev Mode)
                </Text>
                <AppIcon
                  name="arrowForward"
                  size={15}
                  color={ColorTokens.brand.primary}
                />
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={activeDoc !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setLegalDoc(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <Text style={styles.modalTitle}>{activeDoc?.title}</Text>
                <Text style={styles.modalSubtitle}>{activeDoc?.subtitle}</Text>
              </View>
              <Pressable
                onPress={() => setLegalDoc(null)}
                style={({ pressed }) => [
                  styles.modalCloseBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close legal preview">
                <AppIcon
                  name="close"
                  size={18}
                  color={ColorTokens.brand.textPrimary}
                />
              </Pressable>
            </View>

            <View style={styles.modalBody}>
              {activeDoc?.body.map((paragraph, idx) => (
                <Text key={idx} style={styles.modalParagraph}>
                  {paragraph}
                </Text>
              ))}
            </View>

            <PrimaryAuthButton
              title="Close"
              onPress={() => setLegalDoc(null)}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ColorTokens.brand.background,
  },
  scrollContent: {
    flexGrow: 1,
  },
  heroPanel: {
    backgroundColor: ColorTokens.brand.primary,
    paddingHorizontal: 22,
    paddingBottom: 32,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
    position: 'relative',
  },
  heroDecorTop: {
    position: 'absolute',
    right: -45,
    top: -35,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(185, 245, 208, 0.08)',
  },
  heroDecorBottom: {
    position: 'absolute',
    left: -50,
    bottom: -60,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 115, 92, 0.1)',
  },
  heroInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: 16,
  },
  campusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(185, 245, 208, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(185, 245, 208, 0.28)',
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  campusBadgeText: {
    color: ColorTokens.brand.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  brandIconTile: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: ColorTokens.brand.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: {
    color: ColorTokens.text.inverse,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  coralUnderline: {
    marginTop: 3,
    width: 56,
    height: 4,
    borderRadius: Radii.pill,
    backgroundColor: ColorTokens.brand.highlight,
  },
  tagline: {
    color: ColorTokens.text.inverse,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(5, 42, 41, 0.65)',
    borderRadius: Radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  heroPillText: {
    color: ColorTokens.brand.accentSoft,
    fontSize: 12,
    fontWeight: '600',
  },
  bodyContainer: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 22,
    gap: 18,
  },
  introCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 18,
    gap: 8,
  },
  introHeading: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 16.5,
    fontWeight: '800',
    lineHeight: 22,
  },
  introDescription: {
    color: ColorTokens.text.secondary,
    fontSize: 14,
    lineHeight: 21,
  },
  actionsGroup: {
    gap: 12,
  },
  sampleCollegeLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  sampleCollegeLinkText: {
    color: ColorTokens.brand.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  legalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  legalPrefix: {
    color: ColorTokens.text.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  legalLink: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  devCard: {
    marginTop: 4,
    backgroundColor: ColorTokens.surface.cardElevated,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 12,
    alignItems: 'center',
    gap: 6,
  },
  devLabel: {
    color: ColorTokens.text.muted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  devLinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  devLinkText: {
    color: ColorTokens.brand.primary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.78,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(13, 26, 25, 0.56)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    backgroundColor: ColorTokens.brand.background,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 20,
    gap: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitleWrap: {
    flex: 1,
    gap: 2,
  },
  modalTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ColorTokens.surface.cardElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    gap: 10,
  },
  modalParagraph: {
    color: ColorTokens.text.secondary,
    fontSize: 13.5,
    lineHeight: 20,
  },
});

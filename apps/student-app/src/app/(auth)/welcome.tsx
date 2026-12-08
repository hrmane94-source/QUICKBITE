import { type Href, router } from 'expo-router';
import {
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

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();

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
                color={ColorTokens.text.inverse}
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
            accessibilityLabel="Browse supported college campuses">
            <AppIcon
              name="school"
              size={16}
              color={ColorTokens.brand.primary}
            />
            <Text style={styles.sampleCollegeLinkText}>
              Browse Supported Campuses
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
              onPress={() => router.push('/legal/terms' as Href)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Read Terms of Service (Draft)">
              <Text style={styles.legalLink}>Terms of Service</Text>
            </Pressable>
            <Text style={styles.legalPrefix}> and </Text>
            <Pressable
              onPress={() => router.push('/legal/privacy' as Href)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Read Privacy Policy (Draft)">
              <Text style={styles.legalLink}>Privacy Policy</Text>
            </Pressable>
            <Text style={styles.legalPrefix}> (Draft).</Text>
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
    backgroundColor: 'rgba(255, 232, 230, 0.12)',
  },
  heroDecorBottom: {
    position: 'absolute',
    left: -50,
    bottom: -60,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(166, 30, 30, 0.28)',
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
    backgroundColor: 'rgba(166, 30, 30, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 230, 0.35)',
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  campusBadgeText: {
    color: ColorTokens.text.inverse,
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
    backgroundColor: ColorTokens.brand.accent,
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
    backgroundColor: 'rgba(166, 30, 30, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 230, 0.26)',
    borderRadius: Radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  heroPillText: {
    color: ColorTokens.text.inverse,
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
});

import { type Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { PrimaryAuthButton } from '@/components/auth';
import { ColorTokens, Radii } from '@/constants/theme';
import { getCampusById } from '@/data/sample-catalog';
import { useAuth } from '@/state/auth-context';
import { useCart } from '@/state/cart-context';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, selectedCollegeId, isAuthenticated, signOut, isLoading } = useAuth();
  const { selectedCampusId } = useCart();

  const campus = getCampusById(selectedCollegeId ?? selectedCampusId);
  const statusLabel =
    user === null ? 'Not signed in • Auth Prototype' : 'Signed in';

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 20) }]}>
        <Text style={styles.headerTitle}>Profile</Text>
        <Text style={styles.headerSub}>{statusLabel}</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom + 24, 32) },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <AppIcon
              name={user ? 'verifiedUser' : 'profile'}
              size={28}
              color={ColorTokens.brand.primary}
            />
          </View>
          <View style={styles.profileMeta}>
            <Text style={styles.studentName}>
              {user ? user.displayName : 'Guest Student'}
            </Text>
            <Text style={styles.statusText}>{statusLabel}</Text>
            <Text style={styles.studentCampus}>{campus.name}</Text>
          </View>
        </View>

        <View style={styles.campusCard}>
          <View style={styles.campusCardHeader}>
            <AppIcon name="location" size={16} color={ColorTokens.brand.primary} />
            <Text style={styles.campusCardLabel}>Selected Campus</Text>
          </View>
          <Text style={styles.campusName}>{campus.name}</Text>
          <Text style={styles.campusMeta}>
            {campus.shortLabel} • {campus.city}, {campus.state}
          </Text>
        </View>

        <View style={styles.actionsSection}>
          <Pressable
            onPress={() => router.push('/(auth)/welcome' as Href)}
            style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Sign In or Create Account">
            <View style={styles.actionIconBox}>
              <AppIcon name="lock" size={20} color={ColorTokens.brand.primary} />
            </View>
            <View style={styles.actionTextWrap}>
              <Text style={styles.actionTitle}>Sign In or Create Account</Text>
              <Text style={styles.actionSub}>
                Open QuickBite welcome, sign in, and registration screens
              </Text>
            </View>
            <AppIcon
              name="chevronRight"
              size={20}
              color={ColorTokens.text.secondary}
            />
          </Pressable>

          <Pressable
            onPress={() =>
              router.push({
                pathname: '/(auth)/select-college',
                params: { next: 'home' },
              } as Href)
            }
            style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Change Sample College">
            <View style={styles.actionIconBox}>
              <AppIcon name="school" size={20} color={ColorTokens.brand.primary} />
            </View>
            <View style={styles.actionTextWrap}>
              <Text style={styles.actionTitle}>Change Sample College</Text>
              <Text style={styles.actionSub}>
                Switch active sample campus ({campus.shortLabel})
              </Text>
            </View>
            <AppIcon
              name="chevronRight"
              size={20}
              color={ColorTokens.text.secondary}
            />
          </Pressable>
        </View>

        {isAuthenticated && (
          <PrimaryAuthButton
            title="Sign Out"
            variant="secondary"
            loading={isLoading}
            onPress={signOut}
          />
        )}

        <View style={styles.supportCard}>
          <Text style={styles.supportCardHeader}>Support & Legal</Text>

          <Pressable
            onPress={() => router.push('/help' as Href)}
            style={({ pressed }) => [
              styles.supportRow,
              styles.supportRowDivider,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Help and Support">
            <View style={styles.supportIconBox}>
              <AppIcon
                name="ticket"
                size={18}
                color={ColorTokens.brand.primary}
              />
            </View>
            <View style={styles.actionTextWrap}>
              <Text style={styles.supportRowTitle}>Help & Support</Text>
              <Text style={styles.supportRowSub}>
                Pickup flow guide, cancellation rules & support status
              </Text>
            </View>
            <AppIcon
              name="chevronRight"
              size={18}
              color={ColorTokens.text.secondary}
            />
          </Pressable>

          <Pressable
            onPress={() => router.push('/legal/terms' as Href)}
            style={({ pressed }) => [
              styles.supportRow,
              styles.supportRowDivider,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Terms of Service (Draft)">
            <View style={styles.supportIconBox}>
              <AppIcon
                name="receipt"
                size={18}
                color={ColorTokens.brand.primary}
              />
            </View>
            <View style={styles.actionTextWrap}>
              <Text style={styles.supportRowTitle}>
                Terms of Service (Draft)
              </Text>
              <Text style={styles.supportRowSub}>
                Campus pilot scope, cart & pre-preparation cancellation notice
              </Text>
            </View>
            <AppIcon
              name="chevronRight"
              size={18}
              color={ColorTokens.text.secondary}
            />
          </Pressable>

          <Pressable
            onPress={() => router.push('/legal/privacy' as Href)}
            style={({ pressed }) => [
              styles.supportRow,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Privacy Policy (Draft)">
            <View style={styles.supportIconBox}>
              <AppIcon
                name="shield"
                size={18}
                color={ColorTokens.brand.primary}
              />
            </View>
            <View style={styles.actionTextWrap}>
              <Text style={styles.supportRowTitle}>
                Privacy Policy (Draft)
              </Text>
              <Text style={styles.supportRowSub}>
                Prototype data status & planned S5 data minimization
              </Text>
            </View>
            <AppIcon
              name="chevronRight"
              size={18}
              color={ColorTokens.text.secondary}
            />
          </Pressable>
        </View>

        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>
            {user === null ? 'Not signed in • Auth Prototype' : 'Account Connected'}
          </Text>
          <Text style={styles.infoDesc}>
            {user === null
              ? 'Supabase Auth and College ID verification are scheduled for S5. No account session or personal data is stored right now.'
              : `Signed in as ${user.email ?? user.phoneNumber ?? user.displayName}.`}
          </Text>
        </View>

        <Text style={styles.versionFooter}>
          QuickBite Student App • Prototype Build (S3) • Backend integration in S5
        </Text>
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
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTitle: {
    color: '#FAF9F4',
    fontSize: 28,
    fontWeight: '800',
  },
  headerSub: {
    color: ColorTokens.brand.accent,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    gap: 14,
  },
  profileCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileMeta: {
    flex: 1,
    gap: 2,
  },
  studentName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  statusText: {
    color: ColorTokens.brand.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  studentCampus: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
  },
  campusCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 16,
    gap: 4,
  },
  campusCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  campusCardLabel: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  campusName: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  campusMeta: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
  },
  actionsSection: {
    gap: 10,
  },
  actionCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextWrap: {
    flex: 1,
    gap: 2,
  },
  actionTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  actionSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  pressed: {
    opacity: 0.85,
  },
  infoBox: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderRadius: Radii.md,
    padding: 16,
    gap: 4,
  },
  infoTitle: {
    color: ColorTokens.brand.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  infoDesc: {
    color: ColorTokens.brand.primary,
    fontSize: 13,
    lineHeight: 19,
  },
  supportCard: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    overflow: 'hidden',
  },
  supportCardHeader: {
    color: ColorTokens.brand.primary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  supportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  supportRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: ColorTokens.surface.divider,
  },
  supportIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportRowTitle: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  supportRowSub: {
    color: ColorTokens.text.secondary,
    fontSize: 12,
    lineHeight: 16,
  },
  versionFooter: {
    color: ColorTokens.text.muted,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 4,
  },
});

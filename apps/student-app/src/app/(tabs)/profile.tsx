import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Radii } from '@/constants/theme';
import { getCampusById } from '@/data/sample-catalog';
import { useCart } from '@/state/cart-context';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { selectedCampusId } = useCart();
  const campus = getCampusById(selectedCampusId);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 20) }]}>
        <Text style={styles.headerTitle}>Profile</Text>
        <Text style={styles.headerSub}>Sample student preview</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <AppIcon name="profile" size={28} color={ColorTokens.brand.primary} />
          </View>
          <View style={styles.profileMeta}>
            <Text style={styles.studentName}>Campus Student (Sample)</Text>
            <Text style={styles.studentCampus}>{campus.name}</Text>
          </View>
        </View>

        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>Not signed in</Text>
          <Text style={styles.infoDesc}>
            Mobile/Email OTP authentication and College ID OCR scanning are planned for upcoming milestones. No account or personal data is stored right now.
          </Text>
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
  studentCampus: {
    color: ColorTokens.text.secondary,
    fontSize: 13,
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
});

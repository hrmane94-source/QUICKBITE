import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Radii } from '@/constants/theme';
import type { SampleCampus } from '@/data/sample-catalog';

interface CollegeSelectionCardProps {
  campus: SampleCampus;
  selected: boolean;
  onSelect: (campus: SampleCampus) => void;
}

export function CollegeSelectionCard({
  campus,
  selected,
  onSelect,
}: CollegeSelectionCardProps) {
  const unavailable = !campus.isActive;

  return (
    <Pressable
      onPress={() => onSelect(campus)}
      disabled={unavailable}
      style={({ pressed }) => [
        styles.card,
        selected && styles.cardSelected,
        unavailable && styles.cardDisabled,
        pressed && !unavailable && styles.pressed,
      ]}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: unavailable }}
      accessibilityLabel={`${campus.name}, ${campus.city}${unavailable ? ', currently unavailable' : ''}`}>
      <View
        style={[
          styles.iconBox,
          selected && styles.iconBoxSelected,
          unavailable && styles.iconBoxDisabled,
        ]}>
        <AppIcon
          name="school"
          size={20}
          color={
            unavailable
              ? ColorTokens.text.muted
              : selected
                ? '#FAF9F4'
                : ColorTokens.brand.primary
          }
        />
      </View>

      <View style={styles.textWrap}>
        <Text
          style={[styles.name, unavailable && styles.textMuted]}
          numberOfLines={2}>
          {campus.name}
        </Text>
        <Text style={styles.meta}>
          {campus.shortLabel} • {campus.city}, {campus.state}
        </Text>
      </View>

      {unavailable ? (
        <View style={styles.unavailableBadge}>
          <Text style={styles.unavailableText}>Coming soon</Text>
        </View>
      ) : selected ? (
        <AppIcon name="checkCircle" size={22} color={ColorTokens.brand.primary} />
      ) : (
        <View style={styles.radioEmpty} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.lg,
    borderWidth: 1.3,
    borderColor: ColorTokens.surface.divider,
    padding: 14,
  },
  cardSelected: {
    backgroundColor: ColorTokens.brand.accentSoft,
    borderColor: ColorTokens.brand.primary,
  },
  cardDisabled: {
    backgroundColor: ColorTokens.surface.cardElevated,
    opacity: 0.72,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: ColorTokens.brand.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxSelected: {
    backgroundColor: ColorTokens.brand.primary,
  },
  iconBoxDisabled: {
    backgroundColor: ColorTokens.surface.divider,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  textMuted: {
    color: ColorTokens.text.secondary,
  },
  meta: {
    color: ColorTokens.text.secondary,
    fontSize: 12.5,
  },
  unavailableBadge: {
    backgroundColor: ColorTokens.surface.cardLight,
    borderWidth: 1,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  unavailableText: {
    color: ColorTokens.text.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  radioEmpty: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.8,
    borderColor: ColorTokens.surface.divider,
  },
  pressed: {
    opacity: 0.88,
  },
});

import { StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens, Radii } from '@/constants/theme';

interface FormErrorMessageProps {
  message: string | null | undefined;
  variant?: 'inline' | 'banner';
}

export function FormErrorMessage({
  message,
  variant = 'inline',
}: FormErrorMessageProps) {
  if (!message) return null;

  if (variant === 'banner') {
    return (
      <View style={styles.banner} accessibilityRole="alert">
        <AppIcon name="error" size={18} color="#991B1B" />
        <Text style={styles.bannerText}>{message}</Text>
      </View>
    );
  }

  return (
    <Text style={styles.inlineText} accessibilityRole="alert">
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  inlineText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    marginLeft: 2,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bannerText: {
    flex: 1,
    color: '#991B1B',
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
});

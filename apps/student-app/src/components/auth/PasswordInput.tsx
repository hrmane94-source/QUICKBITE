import { useState } from 'react';
import { Pressable, StyleSheet, Text, type TextInputProps, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { AuthInput } from '@/components/auth/AuthInput';
import { ColorTokens } from '@/constants/theme';
import { getPasswordStrength } from '@/utils/auth-validation';

interface PasswordInputProps extends Omit<TextInputProps, 'secureTextEntry'> {
  label: string;
  value: string;
  error?: string;
  showStrength?: boolean;
}

export function PasswordInput({
  label,
  value,
  error,
  showStrength = false,
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength && value.length > 0 ? getPasswordStrength(value) : null;

  return (
    <View>
      <AuthInput
        label={label}
        icon="lock"
        value={value}
        error={error}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        rightElement={
          <Pressable
            onPress={() => setVisible((prev) => !prev)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={visible ? `Hide ${label}` : `Show ${label}`}>
            <AppIcon
              name={visible ? 'visibilityOff' : 'visibility'}
              size={20}
              color={ColorTokens.text.secondary}
            />
          </Pressable>
        }
        {...rest}
      />

      {strength ? (
        <View style={styles.strengthRow}>
          <View style={styles.barsRow}>
            {[1, 2, 3].map((step) => (
              <View
                key={step}
                style={[
                  styles.bar,
                  step <= strength.score &&
                    (strength.score === 1
                      ? styles.barWeak
                      : strength.score === 2
                        ? styles.barFair
                        : styles.barStrong),
                ]}
              />
            ))}
          </View>
          <Text style={styles.strengthLabel}>Strength: {strength.label}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingHorizontal: 2,
    gap: 10,
  },
  barsRow: {
    flexDirection: 'row',
    gap: 6,
    flex: 1,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: 99,
    backgroundColor: ColorTokens.surface.divider,
  },
  barWeak: {
    backgroundColor: ColorTokens.feedback.error,
  },
  barFair: {
    backgroundColor: ColorTokens.feedback.warning,
  },
  barStrong: {
    backgroundColor: ColorTokens.feedback.success,
  },
  strengthLabel: {
    color: ColorTokens.text.secondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
});

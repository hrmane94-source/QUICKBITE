import { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { FormErrorMessage } from '@/components/auth/FormErrorMessage';
import { ColorTokens, Radii } from '@/constants/theme';

export interface AuthInputProps extends TextInputProps {
  label: string;
  icon?: AppIconName;
  error?: string;
  rightElement?: React.ReactNode;
}

export function AuthInput({
  label,
  icon,
  error,
  rightElement,
  style,
  onFocus,
  onBlur,
  ...rest
}: AuthInputProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputBox,
          isFocused && styles.inputBoxFocused,
          Boolean(error) && styles.inputBoxError,
        ]}>
        {icon ? (
          <AppIcon
            name={icon}
            size={18}
            color={
              error
                ? ColorTokens.feedback.error
                : isFocused
                  ? ColorTokens.brand.primary
                  : ColorTokens.text.secondary
            }
          />
        ) : null}

        <TextInput
          style={[styles.input, style]}
          placeholderTextColor={ColorTokens.text.muted}
          onFocus={(event) => {
            setIsFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
          {...rest}
        />

        {rightElement}
      </View>

      <FormErrorMessage message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    color: ColorTokens.brand.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
    marginLeft: 2,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ColorTokens.surface.cardLight,
    borderRadius: Radii.md,
    borderWidth: 1.2,
    borderColor: ColorTokens.surface.divider,
    paddingHorizontal: 14,
    minHeight: 48,
    gap: 10,
  },
  inputBoxFocused: {
    borderColor: ColorTokens.brand.primary,
  },
  inputBoxError: {
    borderColor: ColorTokens.feedback.error,
  },
  input: {
    flex: 1,
    color: ColorTokens.brand.textPrimary,
    fontSize: 15,
    paddingVertical: 10,
  },
});

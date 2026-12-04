import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

export type AppIconName =
  | 'home'
  | 'orders'
  | 'profile'
  | 'search'
  | 'bell'
  | 'location'
  | 'chevronDown'
  | 'chevronRight'
  | 'clock'
  | 'back'
  | 'close'
  | 'add'
  | 'remove'
  | 'storefront'
  | 'bag'
  | 'checkCircle'
  | 'payments'
  | 'wallet'
  | 'ticket'
  | 'receipt';

type SymbolNameProp = ComponentProps<typeof SymbolView>['name'];

const ICON_MAP: Record<AppIconName, SymbolNameProp> = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  orders: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  profile: { ios: 'person', android: 'person', web: 'person' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  location: { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' },
  chevronDown: { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  back: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  add: { ios: 'plus', android: 'add', web: 'add' },
  remove: { ios: 'minus', android: 'remove', web: 'remove' },
  storefront: { ios: 'storefront', android: 'storefront', web: 'storefront' },
  bag: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  payments: { ios: 'banknote', android: 'payments', web: 'payments' },
  wallet: { ios: 'creditcard', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  ticket: { ios: 'ticket', android: 'confirmation_number', web: 'confirmation_number' },
  receipt: { ios: 'doc.text', android: 'receipt_long', web: 'receipt_long' },
};

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function AppIcon({ name, size = 20, color = '#202726', style }: AppIconProps) {
  return (
    <SymbolView
      name={ICON_MAP[name]}
      size={size}
      tintColor={color}
      style={style}
    />
  );
}

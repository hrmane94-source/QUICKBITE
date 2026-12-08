import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ColorTokens, Radii } from '@/constants/theme';
import { useCart } from '@/state/cart-context';

interface CustomTabBarProps {
  state: {
    index: number;
    routes: Array<{ key: string; name: string }>;
  };
  emitter: {
    emit: (event: {
      type: 'tabPress';
      target: string;
      canPreventDefault: boolean;
    }) => { defaultPrevented: boolean };
  };
  navigateToTab: (routeKey: string) => void;
}

const TAB_CONFIG: Record<string, { label: string; icon: AppIconName }> = {
  index: { label: 'Home', icon: 'home' },
  orders: { label: 'Orders', icon: 'orders' },
  profile: { label: 'Profile', icon: 'profile' },
};

function QuickBiteTabBar({ state, emitter, navigateToTab }: CustomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { totalItems } = useCart();

  return (
    <View
      style={[
        styles.barOuter,
        {
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}>
      <View style={styles.barInner}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const config = TAB_CONFIG[route.name] ?? { label: route.name, icon: 'home' as AppIconName };

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={config.label}
              style={({ pressed }) => [
                styles.tabItem,
                isFocused && styles.tabItemActive,
                pressed && styles.tabItemPressed,
              ]}>
              <View style={styles.iconWrap}>
                <AppIcon
                  name={config.icon}
                  size={20}
                  color={isFocused ? ColorTokens.brand.primary : '#FAF9F4'}
                />
                {route.name === 'orders' && totalItems > 0 && (
                  <View
                    style={[
                      styles.dotBadge,
                      isFocused ? styles.dotBadgeFocused : styles.dotBadgeInactive,
                    ]}
                  />
                )}
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  isFocused ? styles.tabLabelActive : styles.tabLabelInactive,
                ]}>
                {config.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function AppTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
      }}
      tabBar={(props) => <QuickBiteTabBar {...(props as unknown as CustomTabBarProps)} />}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barOuter: {
    backgroundColor: ColorTokens.brand.primary,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 8,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 12,
  },
  barInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 22,
    borderRadius: Radii.pill,
    gap: 2,
  },
  tabItemActive: {
    backgroundColor: '#FFFFFF',
  },
  tabItemPressed: {
    opacity: 0.85,
  },
  iconWrap: {
    position: 'relative',
  },
  dotBadge: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
  },
  dotBadgeFocused: {
    backgroundColor: ColorTokens.brand.primary,
    borderColor: '#FFFFFF',
  },
  dotBadgeInactive: {
    backgroundColor: '#FAF9F4',
    borderColor: ColorTokens.brand.primaryDark,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  tabLabelActive: {
    color: ColorTokens.brand.primary,
  },
  tabLabelInactive: {
    color: '#FAF9F4',
  },
});

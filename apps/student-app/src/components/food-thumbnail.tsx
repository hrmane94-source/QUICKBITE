import { Image, type ImageSource } from 'expo-image';
import { memo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { ColorTokens } from '@/constants/theme';
import type { FoodVisualVariant } from '@/data/sample-catalog';

const FOOD_IMAGES: Partial<Record<FoodVisualVariant, ImageSource>> = {
  'vada-pav': require('@/assets/images/food/vada-pav.jpg'),
  poha: require('@/assets/images/food/poha.jpg'),
  'masala-dosa': require('@/assets/images/food/masala-dosa.jpg'),
  samosa: require('@/assets/images/food/samosa.jpg'),
  thali: require('@/assets/images/food/thali.jpg'),
  chai: require('@/assets/images/food/chai.jpg'),
  coffee: require('@/assets/images/food/coffee.jpg'),
  sandwich: require('@/assets/images/food/sandwich.jpg'),
};

const CANTEEN_HERO_IMAGE: ImageSource = require('@/assets/images/food/canteen-hero.jpg');

const FALLBACK_BG: Record<FoodVisualVariant, string> = {
  'vada-pav': '#F2E4CE',
  poha: '#F5EBC4',
  'masala-dosa': '#EFE0C9',
  samosa: '#F1DEC6',
  thali: '#F4F1EC',
  chai: '#EDE0D4',
  coffee: '#E8DDD4',
  sandwich: '#F4F1EC',
  'dessert-placeholder': '#F3E5D8',
};

interface FoodThumbnailProps {
  variant: FoodVisualVariant;
  isVeg?: boolean;
  size?: number;
  width?: number;
  height?: number;
  borderRadius?: number;
  muted?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const FoodThumbnail = memo(function FoodThumbnail({
  variant,
  isVeg = true,
  size = 80,
  width,
  height,
  borderRadius,
  muted = false,
  style,
}: FoodThumbnailProps) {
  const [hasError, setHasError] = useState(false);

  const boxWidth = width ?? size;
  const boxHeight = height ?? size;
  const radius = borderRadius ?? (boxWidth > 96 ? 14 : 12);
  const imageSource = FOOD_IMAGES[variant];

  return (
    <View
      style={[
        styles.thumbContainer,
        {
          width: boxWidth,
          height: boxHeight,
          borderRadius: radius,
          backgroundColor: FALLBACK_BG[variant],
          opacity: muted ? 0.55 : 1,
        },
        style,
      ]}>
      {imageSource && !hasError ? (
        <Image
          source={imageSource}
          style={styles.imageFill}
          contentFit="cover"
          transition={160}
          cachePolicy="memory-disk"
          onError={() => setHasError(true)}
        />
      ) : (
        <View style={styles.fallbackBox}>
          <AppIcon name="orders" size={Math.round(Math.min(boxWidth, boxHeight) * 0.34)} color={ColorTokens.brand.primary} />
        </View>
      )}

      {/* Veg / Non-veg indicator */}
      <View style={styles.vegBadge}>
        <View
          style={[
            styles.vegDot,
            { backgroundColor: isVeg ? '#15803D' : '#B91C1C' },
          ]}
        />
      </View>
    </View>
  );
});

interface CanteenBannerProps {
  title?: string;
  subtitle?: string;
  height?: number;
  borderRadius?: number;
  showBadge?: boolean;
}

export const CanteenBanner = memo(function CanteenBanner({
  subtitle,
  height = 156,
  borderRadius = 0,
  showBadge = false,
}: CanteenBannerProps) {
  const [hasError, setHasError] = useState(false);

  return (
    <View style={[styles.banner, { height, borderRadius }]}>
      {!hasError ? (
        <Image
          source={CANTEEN_HERO_IMAGE}
          style={styles.imageFill}
          contentFit="cover"
          transition={180}
          cachePolicy="memory-disk"
          onError={() => setHasError(true)}
        />
      ) : (
        <View style={styles.bannerFallback}>
          <AppIcon name="storefront" size={36} color={ColorTokens.brand.accent} />
        </View>
      )}

      {/* Subtle bottom scrim so transition into the Charcoal card footer feels seamless */}
      <View style={styles.bottomScrim} pointerEvents="none" />

      {showBadge && subtitle ? (
        <View style={styles.bannerPill}>
          <Text style={styles.bannerPillText} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  thumbContainer: {
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: ColorTokens.surface.cardElevated,
  },
  imageFill: {
    width: '100%',
    height: '100%',
  },
  fallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    width: 15,
    height: 15,
    borderRadius: 3.5,
    borderWidth: 1.2,
    borderColor: '#15803D',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
  },
  banner: {
    width: '100%',
    backgroundColor: '#1E1B1A',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'flex-end',
  },
  bannerFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#A61E1E',
  },
  bottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 44,
    backgroundColor: 'rgba(30, 27, 26, 0.36)',
  },
  bannerPill: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(30, 27, 26, 0.84)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 230, 0.3)',
  },
  bannerPillText: {
    color: '#FAF9F4',
    fontSize: 11,
    fontWeight: '600',
  },
});

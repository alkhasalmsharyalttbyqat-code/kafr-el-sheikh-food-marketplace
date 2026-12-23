import { fontSize, lightColors, radius, shadow, space } from '@kfs/design-tokens';
import type { TextStyle, ViewStyle } from 'react-native';

const px = (value: string): number => Number.parseInt(value, 10);

export const colors = lightColors;

export const spacing = {
  xs: px(space['1']),
  sm: px(space['2']),
  md: px(space['3']),
  lg: px(space['4']),
  xl: px(space['6']),
  xxl: px(space['8']),
} as const;

export const radii = {
  sm: px(radius.sm),
  md: px(radius.md),
  lg: px(radius.lg),
  pill: px(radius.pill),
} as const;

export const sizes = {
  xs: px(fontSize.xs),
  sm: px(fontSize.sm),
  base: px(fontSize.base),
  lg: px(fontSize.lg),
  xl: px(fontSize.xl),
  xxl: px(fontSize['2xl']),
} as const;

export const weights = {
  regular: '400',
  semibold: '600',
  bold: '700',
} as const;

export const cardShadow: ViewStyle = {
  shadowColor: colors.ink,
  shadowOffset: { width: 0, height: shadow.md.offsetY },
  shadowOpacity: shadow.md.opacity,
  shadowRadius: shadow.md.blur,
  elevation: 2,
};

/**
 * The product is Arabic-only, so every string is RTL by construction. Styles
 * state the direction explicitly instead of relying on the native RTL flip:
 * that flip needs an app restart and is off by default, which is exactly how
 * mixed-direction screens appear.
 */
export const rtlText: TextStyle = {
  textAlign: 'right',
  writingDirection: 'rtl',
};

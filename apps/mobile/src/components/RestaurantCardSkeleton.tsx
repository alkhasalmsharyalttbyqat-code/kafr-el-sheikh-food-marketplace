import { StyleSheet, View } from 'react-native';

import { cardShadow, colors, radii, spacing } from '../theme';

/**
 * Static placeholder: no animation loops, so a mid-range phone draws it once
 * while the first page is in flight and the layout never jumps afterwards.
 */
export function RestaurantCardSkeleton({ testID }: { readonly testID?: string }) {
  return (
    <View style={styles.card} testID={testID} accessibilityElementsHidden>
      <View style={styles.avatar} />
      <View style={styles.body}>
        <View style={[styles.line, styles.title]} />
        <View style={[styles.line, styles.short]} />
        <View style={[styles.line, styles.medium]} />
      </View>
    </View>
  );
}

export function RestaurantListSkeleton({ count = 4 }: { readonly count?: number }) {
  return (
    <View style={styles.list} testID="home-skeleton">
      {Array.from({ length: count }, (_unused, index) => (
        <RestaurantCardSkeleton key={index} testID={`home-skeleton-${index}`} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  card: {
    ...cardShadow,
    flexDirection: 'row-reverse',
    gap: spacing.md,
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceAlt,
  },
  body: {
    flex: 1,
    gap: spacing.sm,
  },
  line: {
    height: 12,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceAlt,
  },
  title: {
    width: '55%',
  },
  short: {
    width: '35%',
  },
  medium: {
    width: '70%',
  },
});

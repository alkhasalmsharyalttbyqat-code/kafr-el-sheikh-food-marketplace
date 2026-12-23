import { StyleSheet, Text, View } from 'react-native';
import { formatEGP, formatNumber, t } from '@kfs/shared';
import type { CityRow } from '@kfs/catalog';

import { cardShadow, colors, radii, rtlText, sizes, spacing, weights } from '../theme';

export type RestaurantAvailability = 'open' | 'closed' | 'paused' | 'unscheduled';

/**
 * Open/closed is decided on the server (`is_open_now`) against the city time
 * zone, so the phone clock and the restaurant clock can never disagree.
 */
export function availabilityOf(restaurant: CityRow): RestaurantAvailability {
  if (!restaurant.is_accepting_orders) return 'paused';
  if (!restaurant.has_schedule) return 'unscheduled';
  return restaurant.is_open_now ? 'open' : 'closed';
}

const AVAILABILITY: Record<
  RestaurantAvailability,
  { readonly label: string; readonly background: string; readonly ink: string }
> = {
  open: {
    label: t('customer.restaurant.open'),
    background: colors.success,
    ink: colors.surface,
  },
  closed: {
    label: t('customer.restaurant.closed'),
    background: colors.surfaceAlt,
    ink: colors.danger,
  },
  paused: {
    label: t('customer.restaurant.paused'),
    background: colors.warning,
    ink: colors.surface,
  },
  unscheduled: {
    label: t('customer.restaurant.noSchedule'),
    background: colors.surfaceAlt,
    ink: colors.inkMuted,
  },
};

function initialOf(name: string): string {
  return Array.from(name.trim())[0] ?? '؟';
}

export function RestaurantCard({ restaurant }: { restaurant: CityRow }) {
  const availability = availabilityOf(restaurant);
  const badge = AVAILABILITY[availability];
  const showEta = availability === 'open' && restaurant.eta_minutes !== null;
  const fee = restaurant.delivery_fee_piastres;

  return (
    <View style={styles.card} testID={`restaurant-${restaurant.slug}`}>
      <View style={styles.avatar} accessible={false}>
        <Text style={styles.avatarText}>{initialOf(restaurant.name_ar)}</Text>
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={1}>
            {restaurant.name_ar}
          </Text>
          <View style={[styles.badge, { backgroundColor: badge.background }]}>
            <Text style={[styles.badgeText, { color: badge.ink }]}>{badge.label}</Text>
          </View>
        </View>

        {restaurant.description_ar === null ? null : (
          <Text style={styles.description} numberOfLines={1}>
            {restaurant.description_ar}
          </Text>
        )}

        <View style={styles.metaRow}>
          <Text style={styles.meta}>
            {t('customer.restaurant.minOrder', {
              amount: formatEGP(restaurant.min_order_piastres),
            })}
          </Text>
          <Text style={styles.meta}>
            {fee === null || fee === 0
              ? t('customer.restaurant.freeDelivery')
              : t('customer.restaurant.deliveryFee', { amount: formatEGP(fee) })}
          </Text>
        </View>

        <View style={styles.metaRow}>
          {showEta && restaurant.eta_minutes !== null ? (
            <Text style={styles.meta}>
              {t('customer.restaurant.eta', { count: formatNumber(restaurant.eta_minutes) })}
            </Text>
          ) : null}
          {restaurant.rating_count > 0 ? (
            <Text style={styles.meta}>
              {t('customer.restaurant.rating', { value: formatNumber(restaurant.rating_avg) })}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...rtlText,
    color: colors.primaryDark,
    fontSize: sizes.xl,
    fontWeight: weights.bold,
  },
  body: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  name: {
    ...rtlText,
    flexShrink: 1,
    color: colors.ink,
    fontSize: sizes.lg,
    fontWeight: weights.bold,
  },
  badge: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    ...rtlText,
    fontSize: sizes.xs,
    fontWeight: weights.semibold,
  },
  description: {
    ...rtlText,
    color: colors.inkMuted,
    fontSize: sizes.sm,
  },
  metaRow: {
    flexDirection: 'row-reverse',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  meta: {
    ...rtlText,
    color: colors.inkMuted,
    fontSize: sizes.sm,
  },
});

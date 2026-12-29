import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatEGP, formatNumber, t } from '@kfs/shared';
import type {
  CatalogFailure,
  LocationCity,
  LocationDirectory,
  LocationGovernorate,
  LocationZone,
} from '@kfs/catalog';

import { StateMessage } from '../components/StateMessage';
import { colors, radii, rtlText, sizes, spacing, weights } from '../theme';

export interface LocationScreenProps {
  readonly directory: LocationDirectory | null;
  readonly status: 'loading' | 'ready' | 'error';
  readonly error: CatalogFailure | null;
  readonly onRetry: () => void;
  readonly onSelect: (cityId: string, zoneId: string) => boolean;
  /** Present only when a choice already exists, so the picker can be dismissed. */
  readonly onCancel?: (() => void) | null;
  readonly selectedZoneId?: string | null;
  /** Build-time launch city, highlighted first so the common path is two taps. */
  readonly launchCityCode?: string | null;
  readonly notice?: string | null;
}

type Step = 'governorate' | 'city' | 'zone';

export function LocationScreen({
  directory,
  status,
  error,
  onRetry,
  onSelect,
  onCancel = null,
  selectedZoneId = null,
  launchCityCode = null,
  notice = null,
}: LocationScreenProps) {
  const [step, setStep] = useState<Step>('governorate');
  const [governorate, setGovernorate] = useState<LocationGovernorate | null>(null);
  const [city, setCity] = useState<LocationCity | null>(null);

  const header = (
    <View style={styles.header}>
      <Text style={styles.title}>{t('customer.location.title')}</Text>
      <Text style={styles.subtitle}>{t('customer.location.subtitle')}</Text>
      {notice === null ? null : (
        <View style={styles.notice} testID="location-notice">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}
      {onCancel === null ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          style={styles.cancel}
          testID="location-cancel"
        >
          <Text style={styles.cancelText}>{t('customer.location.back')}</Text>
        </Pressable>
      )}
    </View>
  );

  if (status === 'loading' && directory === null) {
    return (
      <View style={styles.screen} testID="location-loading">
        {header}
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.loadingText}>{t('customer.location.loading')}</Text>
        </View>
      </View>
    );
  }

  if (directory === null || status === 'error') {
    return (
      <View style={styles.screen}>
        {header}
        <StateMessage
          testID="location-error"
          title={t('customer.location.error.title')}
          body={error?.messageAr ?? t('error.customer.network')}
          actionLabel={t('customer.home.retry')}
          onAction={onRetry}
        />
      </View>
    );
  }

  if (directory.governorates.length === 0) {
    return (
      <View style={styles.screen}>
        {header}
        <StateMessage
          testID="location-empty"
          title={t('customer.location.empty.title')}
          body={t('customer.location.empty.body')}
          actionLabel={t('customer.home.retry')}
          onAction={onRetry}
        />
      </View>
    );
  }

  if (step === 'governorate') {
    return (
      <View style={styles.screen}>
        {header}
        <Text style={styles.step}>{t('customer.location.step', { step: 1 })}</Text>
        <Text style={styles.stepTitle}>{t('customer.location.pickGovernorate')}</Text>
        <FlatList
          testID="location-governorates"
          data={directory.governorates}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <ChoiceRow
              testID={`governorate-${item.code}`}
              label={item.name_ar}
              hint={t('customer.location.cityCount', { count: formatNumber(item.cities.length) })}
              onPress={() => {
                setGovernorate(item);
                const only = item.cities.length === 1 ? item.cities[0] : undefined;
                if (only === undefined) {
                  setStep('city');
                  return;
                }
                setCity(only);
                setStep('zone');
              }}
            />
          )}
        />
      </View>
    );
  }

  if (step === 'city' && governorate !== null) {
    const cities =
      launchCityCode === null
        ? governorate.cities
        : [...governorate.cities].sort((a, b) => {
            if (a.code === launchCityCode) return -1;
            if (b.code === launchCityCode) return 1;
            return 0;
          });

    return (
      <View style={styles.screen}>
        {header}
        <Text style={styles.step}>{t('customer.location.step', { step: 2 })}</Text>
        <Text style={styles.stepTitle}>
          {t('customer.location.pickCity')} · {governorate.name_ar}
        </Text>
        <FlatList
          testID="location-cities"
          data={cities}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <ChoiceRow
              testID={`city-${item.code}`}
              label={item.name_ar}
              hint={t('customer.location.zoneCount', {
                count: formatNumber(item.zones.length),
              })}
              highlighted={launchCityCode === item.code}
              onPress={() => {
                setCity(item);
                setStep('zone');
              }}
            />
          )}
          ListFooterComponent={
            <Pressable
              accessibilityRole="button"
              onPress={() => setStep('governorate')}
              style={styles.back}
            >
              <Text style={styles.backText}>{t('customer.location.back')}</Text>
            </Pressable>
          }
        />
      </View>
    );
  }

  if (city === null) {
    return (
      <View style={styles.screen}>
        {header}
        <StateMessage
          testID="location-empty"
          title={t('customer.location.empty.title')}
          body={t('customer.location.empty.body')}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {header}
      <Text style={styles.step}>{t('customer.location.step', { step: 3 })}</Text>
      <Text style={styles.stepTitle}>
        {t('customer.location.pickZone')} · {city.name_ar}
      </Text>
      <ScrollView contentContainerStyle={styles.listContent}>
        <View testID="location-zones">
          {city.zones.map((zone) => (
            <ZoneRow
              key={zone.id}
              zone={zone}
              selected={zone.id === selectedZoneId}
              onPress={() => onSelect(city.id, zone.id)}
            />
          ))}
        </View>
        {city.zones.length === 0 ? (
          <StateMessage
            testID="location-empty-zones"
            title={t('customer.location.empty.title')}
            body={t('customer.location.empty.body')}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            setStep(governorate !== null && governorate.cities.length > 1 ? 'city' : 'governorate')
          }
          style={styles.back}
        >
          <Text style={styles.backText}>{t('customer.location.back')}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function ChoiceRow({
  label,
  hint,
  onPress,
  testID,
  highlighted = false,
}: {
  readonly label: string;
  readonly hint: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly highlighted?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        highlighted && styles.rowHighlighted,
        pressed && styles.rowPressed,
      ]}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowHint}>{hint}</Text>
    </Pressable>
  );
}

function ZoneRow({
  zone,
  selected,
  onPress,
}: {
  readonly zone: LocationZone;
  readonly selected: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={`zone-${zone.name_ar}`}
      style={({ pressed }) => [
        styles.row,
        selected && styles.rowHighlighted,
        pressed && styles.rowPressed,
      ]}
    >
      <Text style={styles.rowLabel}>{zone.name_ar}</Text>
      <Text style={styles.rowHint}>
        {zone.delivery_fee_piastres === 0
          ? t('customer.restaurant.freeDelivery')
          : t('customer.location.zoneFee', { amount: formatEGP(zone.delivery_fee_piastres) })}
        {' · '}
        {t('customer.location.zoneEta', {
          min: formatNumber(zone.eta_min_minutes),
          max: formatNumber(zone.eta_max_minutes),
        })}
        {' · '}
        {t('customer.location.zoneMinOrder', {
          amount: formatEGP(zone.min_order_piastres),
        })}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.xs,
  },
  title: {
    ...rtlText,
    color: colors.ink,
    fontSize: sizes.xxl,
    fontWeight: weights.bold,
  },
  subtitle: {
    ...rtlText,
    color: colors.inkMuted,
    fontSize: sizes.sm,
  },
  notice: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  noticeText: {
    ...rtlText,
    color: colors.ink,
    fontSize: sizes.sm,
  },
  cancel: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
  },
  cancelText: {
    ...rtlText,
    color: colors.primaryDark,
    fontSize: sizes.sm,
    fontWeight: weights.semibold,
  },
  step: {
    ...rtlText,
    color: colors.inkSubtle,
    fontSize: sizes.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  stepTitle: {
    ...rtlText,
    color: colors.ink,
    fontSize: sizes.lg,
    fontWeight: weights.bold,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  row: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  rowHighlighted: {
    borderColor: colors.primary,
  },
  rowPressed: {
    backgroundColor: colors.surfaceAlt,
  },
  rowLabel: {
    ...rtlText,
    color: colors.ink,
    fontSize: sizes.base,
    fontWeight: weights.semibold,
  },
  rowHint: {
    ...rtlText,
    color: colors.inkMuted,
    fontSize: sizes.sm,
  },
  back: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  backText: {
    ...rtlText,
    color: colors.primaryDark,
    fontSize: sizes.base,
    fontWeight: weights.semibold,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...rtlText,
    textAlign: 'center',
    color: colors.inkMuted,
    fontSize: sizes.sm,
  },
});

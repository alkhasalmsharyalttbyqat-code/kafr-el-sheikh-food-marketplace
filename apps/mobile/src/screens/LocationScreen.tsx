import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatEGP, formatNumber, t, type TranslationKey } from '@kfs/shared';
import {
  findSelection,
  type CatalogFailure,
  type LocationCity,
  type LocationDirectory,
  type LocationGovernorate,
  type LocationSelection,
  type LocationZone,
} from '@kfs/catalog';

import { StateMessage } from '../components/StateMessage';
import { colors, radii, rtlText, sizes, spacing, weights } from '../theme';

export interface LocationScreenProps {
  readonly directory: LocationDirectory | null;
  readonly status: 'loading' | 'ready' | 'error';
  readonly error: CatalogFailure | null;
  readonly onRetry: () => void;
  /** Resolves the explicit pair; null means the directory refused it. */
  readonly onConfirm: (cityId: string, zoneId: string) => LocationSelection | null;
  /** Present only when a confirmed choice exists, so the picker can be dismissed. */
  readonly onCancel?: (() => void) | null;
  readonly initialSelection?: LocationSelection | null;
  /** Build-time launch city, highlighted first so the common path is short. */
  readonly launchCityCode?: string | null;
  readonly notice?: string | null;
}

type Step = 'governorate' | 'city' | 'zone';

/**
 * Governorate → city → zone picker. Browsing only moves local state; the
 * shared store is written when the customer presses confirm, so a suggested
 * zone is never presented as a confirmed address.
 */
export function LocationScreen({
  directory,
  status,
  error,
  onRetry,
  onConfirm,
  onCancel = null,
  initialSelection = null,
  launchCityCode = null,
  notice = null,
}: LocationScreenProps) {
  const [step, setStep] = useState<Step>('governorate');
  const [governorateId, setGovernorateId] = useState<string | null>(null);
  const [cityId, setCityId] = useState<string | null>(null);
  const [explicitZoneId, setExplicitZoneId] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);

  const governorate =
    directory?.governorates.find((candidate) => candidate.id === governorateId) ?? null;
  const city = governorate?.cities.find((candidate) => candidate.id === cityId) ?? null;

  useEffect(() => {
    if (directory === null) return;
    if (governorateId !== null && governorate === null) {
      setGovernorateId(null);
      setCityId(null);
      setExplicitZoneId(null);
      setStep('governorate');
      return;
    }
    if (cityId !== null && city === null) {
      setCityId(null);
      setExplicitZoneId(null);
      setStep(governorate !== null && governorate.cities.length > 1 ? 'city' : 'governorate');
    }
  }, [directory, governorateId, governorate, cityId, city]);

  function openCity(nextGovernorate: LocationGovernorate, nextCity: LocationCity): void {
    setGovernorateId(nextGovernorate.id);
    setCityId(nextCity.id);
    setStep('zone');
    setErrorKey(null);
    setExplicitZoneId(
      initialSelection !== null && initialSelection.cityId === nextCity.id
        ? initialSelection.zoneId
        : null,
    );
  }

  function openGovernorate(nextGovernorate: LocationGovernorate): void {
    setErrorKey(null);
    const only = nextGovernorate.cities.length === 1 ? nextGovernorate.cities[0] : undefined;
    if (only !== undefined) {
      openCity(nextGovernorate, only);
      return;
    }
    setGovernorateId(nextGovernorate.id);
    setCityId(null);
    setExplicitZoneId(null);
    setStep('city');
  }

  const header = (
    <View style={styles.header}>
      <Text style={styles.title}>{t('customer.location.title')}</Text>
      <Text style={styles.subtitle}>{t('customer.location.subtitle')}</Text>
      {initialSelection === null ? null : (
        <View style={styles.current} testID="location-current">
          <Text style={styles.currentLabel}>{t('customer.location.current')}</Text>
          <Text style={styles.currentValue}>
            {initialSelection.governorateNameAr} · {initialSelection.cityNameAr} ·{' '}
            {initialSelection.zoneNameAr}
          </Text>
        </View>
      )}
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

  if (directory === null) {
    return (
      <View style={styles.screen}>
        {header}
        {status === 'loading' ? (
          <View style={styles.centered} testID="location-loading">
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>{t('customer.location.loading')}</Text>
          </View>
        ) : (
          <StateMessage
            testID="location-error"
            title={t('customer.location.error.title')}
            body={error?.messageAr ?? t('error.customer.network')}
            actionLabel={t('customer.home.retry')}
            onAction={onRetry}
          />
        )}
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
              onPress={() => openGovernorate(item)}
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
              onPress={() => openCity(governorate, item)}
            />
          )}
          ListFooterComponent={
            <Pressable
              accessibilityRole="button"
              onPress={() => setStep('governorate')}
              style={styles.back}
              testID="location-back"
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
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setStep('governorate');
            setGovernorateId(null);
            setCityId(null);
            setExplicitZoneId(null);
          }}
          style={styles.back}
          testID="location-back"
        >
          <Text style={styles.backText}>{t('customer.location.back')}</Text>
        </Pressable>
      </View>
    );
  }

  const resolved =
    explicitZoneId === null ? null : findSelection(directory, city.id, explicitZoneId);
  const suggestedZoneId =
    explicitZoneId === null && city.zones.length > 0 ? (city.zones[0]?.id ?? null) : null;
  const canConfirm = resolved !== null;
  const backStep = governorate !== null && governorate.cities.length > 1 ? 'city' : 'governorate';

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
              selected={zone.id === explicitZoneId}
              suggested={zone.id === suggestedZoneId}
              onPress={() => {
                setExplicitZoneId(zone.id);
                setErrorKey(null);
              }}
            />
          ))}
        </View>

        {city.zones.length === 0 ? (
          <StateMessage
            testID="location-empty-zones"
            title={t('customer.location.empty.title')}
            body={t('customer.location.empty.body')}
          />
        ) : (
          <View style={styles.summary} testID="location-summary">
            <Text style={styles.summaryLabel}>{t('customer.location.pickZone')}</Text>
            <Text style={styles.summaryValue}>
              {resolved === null
                ? t('customer.location.noZoneSelected')
                : t('customer.location.summary', {
                    governorate: resolved.governorateNameAr,
                    city: resolved.cityNameAr,
                    zone: resolved.zoneNameAr,
                  })}
            </Text>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canConfirm }}
          disabled={!canConfirm}
          onPress={() => {
            if (city === null || explicitZoneId === null) return;
            const selection = onConfirm(city.id, explicitZoneId);
            if (selection === null) {
              setErrorKey('customer.location.invalidSelection');
            }
          }}
          style={({ pressed }) => [
            styles.confirm,
            !canConfirm && styles.confirmDisabled,
            pressed && canConfirm && styles.confirmPressed,
          ]}
          testID="location-confirm"
        >
          <Text style={styles.confirmText}>{t('customer.location.confirm')}</Text>
        </Pressable>
        <Text style={styles.hint}>{t('customer.location.confirmHint')}</Text>
        {errorKey === null ? null : (
          <Text style={styles.error} testID="location-selection-error">
            {t(errorKey)}
          </Text>
        )}

        <Pressable
          accessibilityRole="button"
          onPress={() => setStep(backStep)}
          style={styles.back}
          testID="location-back"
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
  badge = null,
}: {
  readonly label: string;
  readonly hint: string;
  readonly onPress: () => void;
  readonly testID: string;
  readonly highlighted?: boolean;
  readonly badge?: string | null;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: highlighted }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        highlighted && styles.rowHighlighted,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={styles.rowTitle}>
        <Text style={styles.rowLabel}>{label}</Text>
        {badge === null ? null : (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        )}
      </View>
      <Text style={styles.rowHint}>{hint}</Text>
    </Pressable>
  );
}

function ZoneRow({
  zone,
  selected,
  suggested,
  onPress,
}: {
  readonly zone: LocationZone;
  readonly selected: boolean;
  readonly suggested: boolean;
  readonly onPress: () => void;
}) {
  const badge = selected
    ? t('customer.location.selected')
    : suggested
      ? t('customer.location.suggested')
      : null;
  const fee =
    zone.delivery_fee_piastres === 0
      ? t('customer.restaurant.freeDelivery')
      : t('customer.location.zoneFee', { amount: formatEGP(zone.delivery_fee_piastres) });

  return (
    <ChoiceRow
      testID={`zone-${zone.id}`}
      label={zone.name_ar}
      hint={[
        fee,
        t('customer.location.zoneEta', {
          min: formatNumber(zone.eta_min_minutes),
          max: formatNumber(zone.eta_max_minutes),
        }),
        t('customer.location.zoneMinOrder', {
          amount: formatEGP(zone.min_order_piastres),
        }),
      ].join(' · ')}
      highlighted={selected}
      badge={badge}
      onPress={onPress}
    />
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
  current: {
    marginTop: spacing.xs,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: 2,
  },
  currentLabel: {
    ...rtlText,
    color: colors.primaryDark,
    fontSize: sizes.xs,
    fontWeight: weights.semibold,
  },
  currentValue: {
    ...rtlText,
    color: colors.ink,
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
    borderWidth: 2,
  },
  rowPressed: {
    backgroundColor: colors.surfaceAlt,
  },
  rowTitle: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowLabel: {
    ...rtlText,
    flexShrink: 1,
    color: colors.ink,
    fontSize: sizes.base,
    fontWeight: weights.semibold,
  },
  rowHint: {
    ...rtlText,
    color: colors.inkMuted,
    fontSize: sizes.sm,
  },
  badge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    ...rtlText,
    color: colors.primaryDark,
    fontSize: sizes.xs,
    fontWeight: weights.semibold,
  },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  summaryLabel: {
    ...rtlText,
    color: colors.inkSubtle,
    fontSize: sizes.xs,
  },
  summaryValue: {
    ...rtlText,
    color: colors.ink,
    fontSize: sizes.sm,
    fontWeight: weights.semibold,
  },
  confirm: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  confirmDisabled: {
    backgroundColor: colors.border,
  },
  confirmPressed: {
    backgroundColor: colors.primaryDark,
  },
  confirmText: {
    ...rtlText,
    color: colors.surface,
    fontSize: sizes.base,
    fontWeight: weights.bold,
  },
  hint: {
    ...rtlText,
    textAlign: 'center',
    color: colors.inkMuted,
    fontSize: sizes.xs,
    marginTop: spacing.xs,
  },
  error: {
    ...rtlText,
    textAlign: 'center',
    color: colors.danger,
    fontSize: sizes.sm,
    marginTop: spacing.xs,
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

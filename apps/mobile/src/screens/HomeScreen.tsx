import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { t } from '@kfs/shared';
import type { CatalogFailure, CatalogService } from '@kfs/catalog';

import { RestaurantCard } from '../components/RestaurantCard';
import { RestaurantListSkeleton } from '../components/RestaurantCardSkeleton';
import { StateMessage } from '../components/StateMessage';
import { useHomeFeed } from '../hooks/useHomeFeed';
import { colors, radii, rtlText, sizes, spacing, weights } from '../theme';

export interface HomeScreenProps {
  readonly service: CatalogService;
  readonly cityId: string | null;
  readonly zoneId?: string | null;
  /** Shown in the header so the customer knows what the list is filtered by. */
  readonly zoneName?: string | null;
  readonly cityName?: string | null;
  readonly onChangeZone?: (() => void) | null;
}

/**
 * Remounts the feed when the confirmed location changes. That is what drops
 * the previous zone's rows immediately: `useHomeFeed` keeps its rows while a
 * refresh runs, and a refresh is the right behaviour for the same location.
 */
export function HomeScreen(props: HomeScreenProps) {
  const locationKey = `${props.cityId ?? 'none'}|${props.zoneId ?? 'all'}`;
  return <HomeFeed key={locationKey} {...props} />;
}

function HomeFeed({
  service,
  cityId,
  zoneId = null,
  zoneName = null,
  cityName = null,
  onChangeZone = null,
}: HomeScreenProps) {
  const feed = useHomeFeed(service, cityId, zoneId);
  const isEmpty = feed.rows.length === 0;
  const firstPageLoading = feed.status === 'loading' && isEmpty;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {cityName === null
            ? t('customer.home.title')
            : t('customer.home.titleFor', { city: cityName })}
        </Text>
        <Text style={styles.subtitle}>{t('customer.home.subtitle')}</Text>

        {zoneName === null ? null : (
          <View style={styles.zoneRow}>
            <Text style={styles.zoneText} numberOfLines={1}>
              {t('customer.location.deliveringTo')}: {zoneName}
            </Text>
            {onChangeZone === null ? null : (
              <Pressable
                accessibilityRole="button"
                onPress={onChangeZone}
                style={({ pressed }) => [styles.zoneButton, pressed && styles.zoneButtonPressed]}
                testID="home-change-zone"
              >
                <Text style={styles.zoneButtonText}>{t('customer.location.change')}</Text>
              </Pressable>
            )}
          </View>
        )}

        {feed.status === 'ready' && !isEmpty ? (
          <Text style={styles.count}>{t('customer.home.count', { count: feed.rows.length })}</Text>
        ) : null}
      </View>

      {firstPageLoading ? (
        <View testID="home-loading">
          <RestaurantListSkeleton />
        </View>
      ) : feed.status === 'error' && isEmpty ? (
        <StateMessage
          testID="home-error"
          title={t('customer.home.error.title')}
          body={feed.error?.messageAr}
          actionLabel={t('customer.home.retry')}
          onAction={feed.refresh}
        />
      ) : isEmpty ? (
        <StateMessage
          testID="home-empty"
          title={t('customer.home.empty.title')}
          body={t('customer.home.empty.body')}
          actionLabel={
            onChangeZone === null ? t('customer.home.retry') : t('customer.location.change')
          }
          onAction={onChangeZone ?? feed.refresh}
        />
      ) : (
        <FlatList
          testID="home-list"
          data={feed.rows}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <RestaurantCard restaurant={item} zoneId={zoneId} />}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={feed.refreshing}
              onRefresh={feed.refresh}
              tintColor={colors.primary}
            />
          }
          ListFooterComponent={
            <ListFooter
              hasMore={feed.hasMore}
              loadingMore={feed.loadingMore}
              error={feed.moreError ?? feed.error}
              onRetry={feed.moreError === null ? feed.refresh : feed.loadMore}
              onLoadMore={feed.loadMore}
            />
          }
        />
      )}
    </View>
  );
}

interface ListFooterProps {
  readonly hasMore: boolean;
  readonly loadingMore: boolean;
  readonly error: CatalogFailure | null;
  /** Recovers from whatever the footer is currently reporting. */
  readonly onRetry: () => void;
  readonly onLoadMore: () => void;
}

function ListFooter({ hasMore, loadingMore, error, onRetry, onLoadMore }: ListFooterProps) {
  if (loadingMore) {
    return (
      <View style={styles.footer} testID="home-loading-more">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (error !== null) {
    return (
      <StateMessage
        testID="home-more-error"
        title={error.messageAr}
        actionLabel={t('customer.home.retry')}
        onAction={onRetry}
      />
    );
  }

  if (hasMore) {
    return (
      <View style={styles.footer}>
        <Pressable accessibilityRole="button" onPress={onLoadMore} style={styles.loadMore}>
          <Text style={styles.loadMoreText}>{t('customer.home.loadMore')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.footer}>
      <Text style={styles.footerEnd}>{t('customer.home.end')}</Text>
    </View>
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
  zoneRow: {
    marginTop: spacing.xs,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  zoneText: {
    ...rtlText,
    flexShrink: 1,
    color: colors.primaryDark,
    fontSize: sizes.sm,
    fontWeight: weights.semibold,
  },
  zoneButton: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  zoneButtonPressed: {
    backgroundColor: colors.surface,
  },
  zoneButtonText: {
    ...rtlText,
    color: colors.primaryDark,
    fontSize: sizes.xs,
    fontWeight: weights.bold,
  },
  count: {
    ...rtlText,
    color: colors.primaryDark,
    fontSize: sizes.xs,
    fontWeight: weights.semibold,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  footer: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  loadMore: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  loadMoreText: {
    ...rtlText,
    textAlign: 'center',
    color: colors.primaryDark,
    fontSize: sizes.base,
    fontWeight: weights.semibold,
  },
  footerEnd: {
    ...rtlText,
    textAlign: 'center',
    color: colors.inkSubtle,
    fontSize: sizes.sm,
  },
});

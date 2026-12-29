import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { t } from '@kfs/shared';

import { StateMessage } from './components/StateMessage';
import { cityCodeFrom, readMobileEnv } from './env';
import { useCustomerLocation } from './hooks/useCustomerLocation';
import { useLocations } from './hooks/useLocations';
import { createLocationStore } from './lib/locationStore';
import { createSecureStorage } from './lib/secureStore';
import { createKfsClient } from './lib/supabase';
import { HomeScreen } from './screens/HomeScreen';
import { LocationScreen } from './screens/LocationScreen';
import { createMobileCatalogService } from './services/catalog';
import { colors, rtlText, sizes, spacing } from './theme';

/**
 * The composition root builds the client and the services once; every screen
 * receives them as props (P8 rule). Location is chosen before the feed, so the
 * customer never sees restaurants they cannot actually order from.
 */
export default function App() {
  const env = useMemo(() => readMobileEnv(), []);
  const launchCityCode = useMemo(() => cityCodeFrom(), []);
  const storage = useMemo(() => createSecureStorage(SecureStore), []);
  const client = useMemo(
    () => (env.ok ? createKfsClient(env.data, storage) : null),
    [env, storage],
  );
  const service = useMemo(
    () => (client === null ? null : createMobileCatalogService(client)),
    [client],
  );
  const locationStore = useMemo(() => createLocationStore(storage), [storage]);

  const locations = useLocations(service);
  const location = useCustomerLocation(locationStore, locations);

  return (
    <SafeAreaProvider>
      <Shell>
        {!env.ok ? (
          <StateMessage
            testID="config-error"
            title={t('customer.config.error.title')}
            body={t('customer.config.error.body')}
          />
        ) : service === null || location.status === 'loading' ? (
          <View style={styles.centered} testID="app-loading">
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>{t('customer.home.loading')}</Text>
          </View>
        ) : location.choosing || location.selection === null ? (
          <LocationScreen
            directory={location.directory}
            status={location.directoryStatus}
            error={location.directoryError}
            onRetry={location.reloadDirectory}
            onSelect={location.choose}
            onCancel={location.selection === null ? null : location.closePicker}
            selectedZoneId={location.selection?.zoneId ?? null}
            launchCityCode={launchCityCode}
            notice={location.stale ? t('customer.location.stale') : null}
          />
        ) : (
          <HomeScreen
            service={service}
            cityId={location.selection.cityId}
            zoneId={location.selection.zoneId}
            zoneName={location.selection.zoneNameAr}
            cityName={location.selection.cityNameAr}
            onChangeZone={location.openPicker}
          />
        )}
      </Shell>
    </SafeAreaProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.shell} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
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

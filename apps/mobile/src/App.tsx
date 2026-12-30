import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { CatalogService, LocationSelection } from '@kfs/catalog';
import { t } from '@kfs/shared';

import { StateMessage } from './components/StateMessage';
import { cityCodeFrom, readMobileEnv } from './env';
import { useCustomerLocation } from './hooks/useCustomerLocation';
import { createLocationStore } from './lib/locationStore';
import { createSecureStorage } from './lib/secureStore';
import { createKfsClient } from './lib/supabase';
import { HomeScreen } from './screens/HomeScreen';
import { LocationScreen } from './screens/LocationScreen';
import { createMobileCatalogService } from './services/catalog';
import { colors } from './theme';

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

  return (
    <SafeAreaProvider>
      <Shell>
        {service === null ? (
          <StateMessage
            testID="config-error"
            title={t('customer.config.error.title')}
            body={t('customer.config.error.body')}
          />
        ) : (
          <LocationApp service={service} launchCityCode={launchCityCode} />
        )}
      </Shell>
    </SafeAreaProvider>
  );
}

function LocationApp({
  service,
  launchCityCode,
}: {
  readonly service: CatalogService;
  readonly launchCityCode: string;
}) {
  const store = useMemo(() => createLocationStore(), []);
  const location = useCustomerLocation(service, { store });
  const { select, status, directory, selection, error, retry } = location;

  const [pickerOpen, setPickerOpen] = useState(true);
  const [confirmed, setConfirmed] = useState<LocationSelection | null>(null);

  const confirm = useCallback(
    (cityId: string, zoneId: string) => {
      const next = select(cityId, zoneId);
      if (next === null) return null;
      setConfirmed(next);
      setPickerOpen(false);
      return next;
    },
    [select],
  );

  const cancel = useCallback(() => {
    if (confirmed === null) return;
    const restored = select(confirmed.cityId, confirmed.zoneId);
    if (restored === null) {
      setConfirmed(null);
      return;
    }
    setPickerOpen(false);
  }, [confirmed, select]);

  const changeZone = useCallback(() => {
    setPickerOpen(true);
  }, []);

  useEffect(() => {
    if (pickerOpen || confirmed === null) return;
    if (status === 'ready' && directory !== null && selection === null) {
      setConfirmed(null);
      setPickerOpen(true);
    }
  }, [pickerOpen, confirmed, status, directory, selection]);

  const active = selection ?? confirmed;
  const notice =
    pickerOpen && confirmed !== null && status === 'error'
      ? t('customer.location.refreshFailed')
      : null;

  if (!pickerOpen && active !== null) {
    return (
      <HomeScreen
        service={service}
        cityId={active.cityId}
        zoneId={active.zoneId}
        zoneName={active.zoneNameAr}
        cityName={active.cityNameAr}
        onChangeZone={changeZone}
      />
    );
  }

  return (
    <LocationScreen
      directory={directory}
      status={status}
      error={error}
      onRetry={retry}
      onConfirm={confirm}
      onCancel={confirmed === null ? null : cancel}
      initialSelection={confirmed}
      launchCityCode={launchCityCode}
      notice={notice}
    />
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
});

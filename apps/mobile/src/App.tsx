import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { t } from '@kfs/shared';

import { StateMessage } from './components/StateMessage';
import { cityCodeFrom, readMobileEnv } from './env';
import { useCityId } from './hooks/useCityId';
import { createSecureStorage } from './lib/secureStore';
import { createKfsClient } from './lib/supabase';
import { HomeScreen } from './screens/HomeScreen';
import { createMobileCatalogService } from './services/catalog';
import { cityLookupFor } from './services/city';
import { colors, rtlText, sizes, spacing } from './theme';

export default function App() {
  const env = useMemo(() => readMobileEnv(), []);
  const cityCode = useMemo(() => cityCodeFrom(), []);
  const storage = useMemo(() => createSecureStorage(SecureStore), []);
  const client = useMemo(
    () => (env.ok ? createKfsClient(env.data, storage) : null),
    [env, storage],
  );
  const service = useMemo(
    () => (client === null ? null : createMobileCatalogService(client)),
    [client],
  );
  const lookup = useMemo(() => (client === null ? null : cityLookupFor(client)), [client]);
  const city = useCityId(lookup, cityCode);

  return (
    <SafeAreaProvider>
      <Shell>
        {!env.ok ? (
          <StateMessage
            testID="config-error"
            title={t('customer.config.error.title')}
            body={t('customer.config.error.body')}
          />
        ) : service === null || city.state.status === 'loading' ? (
          <View style={styles.centered} testID="app-loading">
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>{t('customer.home.loading')}</Text>
          </View>
        ) : city.state.status !== 'ready' ? (
          <StateMessage
            testID="city-error"
            title={t('customer.home.error.title')}
            body={
              city.state.status === 'missing'
                ? t('customer.city.missing')
                : t('error.customer.network')
            }
            actionLabel={t('customer.home.retry')}
            onAction={city.retry}
          />
        ) : (
          <HomeScreen service={service} cityId={city.state.cityId} />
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

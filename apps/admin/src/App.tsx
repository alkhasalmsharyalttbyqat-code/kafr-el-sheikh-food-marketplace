import { useCallback, useEffect, useState } from 'react';
import type { AdminIdentity, AdminService, CityRow, MfaStep } from '@kfs/admin';
import { nextMfaStep } from '@kfs/admin';
import { t } from '@kfs/shared';
import { LoginScreen } from './components/LoginScreen';
import { MfaScreen, type EnrolledFactor } from './components/MfaScreen';
import { Shell, type ScreenKey } from './components/Shell';
import { Toasts } from './components/Toasts';
import { useToasts } from './hooks/useToasts';
import { AuditScreen } from './screens/AuditScreen';
import { CouponsScreen } from './screens/CouponsScreen';
import { GeographyScreen } from './screens/GeographyScreen';
import { OrdersScreen } from './screens/OrdersScreen';
import { OverviewScreen } from './screens/OverviewScreen';
import { RestaurantsScreen } from './screens/RestaurantsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { UsersScreen } from './screens/UsersScreen';

export interface MfaSnapshot {
  readonly currentLevel: 'aal1' | 'aal2' | null;
  readonly nextLevel: 'aal1' | 'aal2' | null;
  readonly verifiedFactors: number;
  readonly verifiedFactorId: string | null;
}

export interface AdminAppDeps {
  signIn(email: string, password: string): Promise<{ ok: boolean; message?: string }>;
  currentSession(): Promise<{ userId: string } | null>;
  signOut(): Promise<void>;
  mfaStatus(): Promise<{ ok: boolean; message?: string; data?: MfaSnapshot }>;
  enrollTotp(): Promise<{ ok: boolean; message?: string; data?: EnrolledFactor }>;
  submitTotp(factorId: string, code: string): Promise<{ ok: boolean; message?: string }>;
  createService(userId: string): AdminService;
}

type Stage =
  | { readonly kind: 'boot' }
  | { readonly kind: 'signedOut'; readonly error: string | null }
  | { readonly kind: 'blocked'; readonly message: string }
  | {
      readonly kind: 'mfa';
      readonly userId: string;
      readonly service: AdminService;
      readonly step: Extract<MfaStep, 'enroll' | 'challenge'>;
      readonly factorId: string | null;
      readonly error: string | null;
    }
  | {
      readonly kind: 'ready';
      readonly userId: string;
      readonly service: AdminService;
      readonly identity: AdminIdentity;
      readonly cities: readonly CityRow[];
      readonly cityId: string;
    };

export function App({ deps }: { deps: AdminAppDeps }) {
  const [stage, setStage] = useState<Stage>({ kind: 'boot' });
  const [submitting, setSubmitting] = useState(false);
  const [enrollment, setEnrollment] = useState<EnrolledFactor | null>(null);
  const [screen, setScreen] = useState<ScreenKey>('overview');
  const toasts = useToasts();

  const enterConsole = useCallback(
    async (userId: string, service: AdminService) => {
      const identityResult = await service.loadIdentity();
      if (!identityResult.ok) {
        setStage({ kind: 'blocked', message: identityResult.messageAr });
        return;
      }

      const status = await deps.mfaStatus();
      if (!status.ok || status.data === undefined) {
        setStage({ kind: 'blocked', message: status.message ?? t('admin.mfa.blocked') });
        return;
      }

      const step = nextMfaStep({ ...status.data, canOpenConsole: true });
      if (step === 'blocked') {
        setStage({ kind: 'blocked', message: t('admin.mfa.blocked') });
        return;
      }
      if (step === 'enroll' || step === 'challenge') {
        setStage({
          kind: 'mfa',
          userId,
          service,
          step,
          factorId: status.data.verifiedFactorId,
          error: null,
        });
        return;
      }

      const citiesResult = await service.loadCities();
      const cities = citiesResult.ok ? citiesResult.data : [];
      const cityId = identityResult.data.cityId ?? cities[0]?.id;
      if (cityId === undefined) {
        setStage({ kind: 'blocked', message: t('admin.mfa.blocked') });
        return;
      }

      setStage({ kind: 'ready', userId, service, identity: identityResult.data, cities, cityId });
    },
    [deps],
  );

  useEffect(() => {
    let cancelled = false;
    void deps.currentSession().then(async (session) => {
      if (cancelled) return;
      if (session === null) {
        setStage({ kind: 'signedOut', error: null });
        return;
      }
      await enterConsole(session.userId, deps.createService(session.userId));
    });
    return () => {
      cancelled = true;
    };
  }, [deps, enterConsole]);

  async function signIn(email: string, password: string) {
    setSubmitting(true);
    const result = await deps.signIn(email, password);
    setSubmitting(false);
    if (!result.ok) {
      setStage({ kind: 'signedOut', error: result.message ?? t('common.error') });
      return;
    }
    const session = await deps.currentSession();
    if (session === null) {
      setStage({ kind: 'signedOut', error: t('common.error') });
      return;
    }
    await enterConsole(session.userId, deps.createService(session.userId));
  }

  async function enroll() {
    setSubmitting(true);
    const result = await deps.enrollTotp();
    setSubmitting(false);
    if (!result.ok || result.data === undefined) {
      if (stage.kind === 'mfa') {
        setStage({ ...stage, error: result.message ?? t('common.error') });
      }
      return;
    }
    setEnrollment(result.data);
    if (stage.kind === 'mfa') {
      setStage({ ...stage, factorId: result.data.factorId, error: null });
    }
  }

  async function submitCode(factorId: string, code: string) {
    setSubmitting(true);
    const result = await deps.submitTotp(factorId, code);
    setSubmitting(false);
    if (!result.ok) {
      if (stage.kind === 'mfa') {
        setStage({ ...stage, error: result.message ?? t('admin.mfa.invalid') });
      }
      return;
    }
    setEnrollment(null);
    if (stage.kind === 'mfa') {
      await enterConsole(stage.userId, stage.service);
    }
  }

  async function signOut() {
    await deps.signOut();
    setStage({ kind: 'signedOut', error: null });
  }

  if (stage.kind === 'boot') {
    return (
      <main className="auth">
        <p className="auth__hint">{t('common.loading')}</p>
      </main>
    );
  }

  if (stage.kind === 'signedOut') {
    return (
      <LoginScreen
        onSubmit={(email, password) => void signIn(email, password)}
        submitting={submitting}
        error={stage.error}
      />
    );
  }

  if (stage.kind === 'blocked') {
    return (
      <main className="auth">
        <div className="auth__card">
          <p className="alert alert--error" role="alert">
            {stage.message}
          </p>
          <button className="button button--ghost" type="button" onClick={() => void signOut()}>
            {t('admin.logout')}
          </button>
        </div>
      </main>
    );
  }

  if (stage.kind === 'mfa') {
    return (
      <MfaScreen
        step={stage.step}
        factorId={stage.factorId}
        enrollment={enrollment}
        submitting={submitting}
        error={stage.error}
        onEnroll={() => void enroll()}
        onSubmitCode={(factorId, code) => void submitCode(factorId, code)}
      />
    );
  }

  const cityName = stage.cities.find((city) => city.id === stage.cityId)?.nameAr ?? null;

  return (
    <>
      <Shell
        identity={stage.identity}
        cityName={cityName}
        cities={stage.cities}
        cityId={stage.cityId}
        active={screen}
        onNavigate={setScreen}
        onSelectCity={(nextCityId) => setStage({ ...stage, cityId: nextCityId })}
        onSignOut={() => void signOut()}
      >
        {screen === 'overview' && <OverviewScreen service={stage.service} cityId={stage.cityId} />}
        {screen === 'geography' && (
          <GeographyScreen
            service={stage.service}
            identity={stage.identity}
            cityId={stage.cityId}
            onToast={toasts.push}
          />
        )}
        {screen === 'restaurants' && (
          <RestaurantsScreen service={stage.service} cityId={stage.cityId} onToast={toasts.push} />
        )}
        {screen === 'orders' && (
          <OrdersScreen service={stage.service} cityId={stage.cityId} onToast={toasts.push} />
        )}
        {screen === 'coupons' && (
          <CouponsScreen service={stage.service} cityId={stage.cityId} onToast={toasts.push} />
        )}
        {screen === 'users' && (
          <UsersScreen
            service={stage.service}
            identity={stage.identity}
            cityId={stage.cityId}
            onToast={toasts.push}
          />
        )}
        {screen === 'audit' && <AuditScreen service={stage.service} cityId={stage.cityId} />}
        {screen === 'settings' && (
          <SettingsScreen
            service={stage.service}
            identity={stage.identity}
            cityId={stage.cityId}
            onToast={toasts.push}
          />
        )}
      </Shell>
      <Toasts items={toasts.items} onDismiss={toasts.dismiss} />
    </>
  );
}

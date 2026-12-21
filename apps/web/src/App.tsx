import { useEffect, useState } from 'react';
import type {
  ChannelStatus,
  MerchantOrder,
  MerchantOrdersService,
  RestaurantSummary,
} from '@kfs/orders';
import { t } from '@kfs/shared';
import { BoardScreen } from './components/BoardScreen';
import { LoginScreen } from './components/LoginScreen';
import { RestaurantPicker } from './components/RestaurantPicker';
import type { BoardSubscriptionLike } from './hooks/useMerchantBoard';

export interface MerchantAppDeps {
  signIn(email: string, password: string): Promise<{ ok: boolean; message?: string }>;
  currentSession(): Promise<{ userId: string; email: string | null } | null>;
  signOut(): Promise<void>;
  loadRestaurants(
    userId: string,
  ): Promise<{ ok: boolean; message?: string; data?: readonly RestaurantSummary[] }>;
  createService(userId: string): MerchantOrdersService;
  subscribe(
    userId: string,
    restaurantId: string,
    handlers: {
      onOrder: (order: MerchantOrder) => void;
      onStatus: (status: ChannelStatus) => void;
    },
  ): BoardSubscriptionLike;
}

type Stage =
  | { readonly kind: 'boot' }
  | { readonly kind: 'signedOut' }
  | { readonly kind: 'noAccess'; readonly message: string }
  | {
      readonly kind: 'pick';
      readonly userId: string;
      readonly restaurants: readonly RestaurantSummary[];
    }
  | { readonly kind: 'ready'; readonly userId: string; readonly restaurant: RestaurantSummary };

export function App({ deps }: { deps: MerchantAppDeps }) {
  const [stage, setStage] = useState<Stage>({ kind: 'boot' });

  async function openFor(userId: string) {
    const result = await deps.loadRestaurants(userId);
    if (!result.ok) {
      setStage({ kind: 'noAccess', message: result.message ?? t('common.error') });
      return;
    }
    const restaurants = result.data ?? [];
    if (restaurants.length === 0) {
      setStage({ kind: 'noAccess', message: t('merchant.login.noMembership') });
      return;
    }
    const first = restaurants[0];
    if (restaurants.length === 1 && first !== undefined) {
      setStage({ kind: 'ready', userId, restaurant: first });
      return;
    }
    setStage({ kind: 'pick', userId, restaurants });
  }

  useEffect(() => {
    let alive = true;
    void deps.currentSession().then((session) => {
      if (!alive) return;
      if (session === null) setStage({ kind: 'signedOut' });
      else void openFor(session.userId);
    });
    return () => {
      alive = false;
    };
  }, [deps]);

  async function signIn(email: string, password: string) {
    const result = await deps.signIn(email, password);
    if (!result.ok) return result;
    const session = await deps.currentSession();
    if (session === null) return { ok: false, message: t('error.auth.required') };
    await openFor(session.userId);
    return { ok: true };
  }

  async function signOut() {
    await deps.signOut();
    setStage({ kind: 'signedOut' });
  }

  if (stage.kind === 'boot') {
    return <p className="board__loading">{t('common.loading')}</p>;
  }

  if (stage.kind === 'signedOut') {
    return <LoginScreen onSubmit={signIn} />;
  }

  if (stage.kind === 'noAccess') {
    return (
      <main className="auth">
        <div className="auth__card">
          <p className="alert alert--error" role="alert">
            {stage.message}
          </p>
          <button
            type="button"
            className="btn btn--ghost btn--block"
            onClick={() => void signOut()}
          >
            {t('merchant.logout')}
          </button>
        </div>
      </main>
    );
  }

  if (stage.kind === 'pick') {
    return (
      <RestaurantPicker
        restaurants={stage.restaurants}
        onPick={(restaurantId) => {
          const restaurant = stage.restaurants.find((entry) => entry.id === restaurantId);
          if (restaurant !== undefined) {
            setStage({ kind: 'ready', userId: stage.userId, restaurant });
          }
        }}
      />
    );
  }

  return (
    <BoardScreen
      restaurant={stage.restaurant}
      service={deps.createService(stage.userId)}
      subscribe={(handlers) => deps.subscribe(stage.userId, stage.restaurant.id, handlers)}
      onSignOut={() => void signOut()}
    />
  );
}

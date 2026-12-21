import '@kfs/design-tokens/tokens.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createSupabaseOrdersGateway, subscribeToBoard } from '@kfs/orders/supabase';
import { createMerchantOrdersService } from '@kfs/orders';
import { App, type MerchantAppDeps } from './App';
import { readEnv } from './env';
import { createSignInService } from './lib/auth';
import { asOrdersClient, createBrowserClient } from './lib/supabase';

const env = readEnv(import.meta.env);

if (env === null) {
  const root = document.getElementById('root');
  if (root !== null) {
    root.innerHTML =
      '<main class="auth"><div class="auth__card"><p class="alert alert--error">' +
      'مطلوب ضبط VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY قبل تشغيل اللوحة.' +
      '</p></div></main>';
  }
} else {
  const client = createBrowserClient(env);
  const signInService = createSignInService(client);
  const ordersClient = asOrdersClient(client);

  const deps: MerchantAppDeps = {
    async signIn(email, password) {
      const result = await signInService.signIn({ email, password });
      return result.ok ? { ok: true } : { ok: false, message: result.messageAr };
    },
    async currentSession() {
      const { data } = await client.auth.getSession();
      const user = data.session?.user;
      return user === undefined ? null : { userId: user.id, email: user.email ?? null };
    },
    async signOut() {
      await client.auth.signOut();
    },
    async loadRestaurants(userId) {
      const service = createMerchantOrdersService({
        gateway: createSupabaseOrdersGateway(ordersClient, { userId }),
      });
      const result = await service.loadRestaurants();
      return result.ok ? { ok: true, data: result.data } : { ok: false, message: result.messageAr };
    },
    createService(userId) {
      return createMerchantOrdersService({
        gateway: createSupabaseOrdersGateway(ordersClient, { userId }),
      });
    },
    subscribe(userId, restaurantId, handlers) {
      void userId;
      return subscribeToBoard(ordersClient, { restaurantId, handlers });
    },
  };

  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <App deps={deps} />
    </StrictMode>,
  );
}

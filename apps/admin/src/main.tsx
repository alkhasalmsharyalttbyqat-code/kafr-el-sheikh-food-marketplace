import '@kfs/design-tokens/tokens.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, type AdminAppDeps } from './App';
import { readEnv } from './env';
import { createService } from './lib/admin';
import { createAdminAuthService } from './lib/auth';
import { asAdminClient, createBrowserClient } from './lib/supabase';

const env = readEnv(import.meta.env);

if (env === null) {
  const root = document.getElementById('root');
  if (root !== null) {
    root.innerHTML =
      '<main class="auth"><div class="auth__card"><p class="alert alert--error">' +
      'مطلوب ضبط VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY قبل تشغيل لوحة الإدارة.' +
      '</p></div></main>';
  }
} else {
  const client = createBrowserClient(env);
  const auth = createAdminAuthService(client);
  const adminClient = asAdminClient(client);

  const deps: AdminAppDeps = {
    async signIn(email, password) {
      const result = await auth.signIn({ email, password });
      return result.ok ? { ok: true } : { ok: false, message: result.messageAr };
    },
    async currentSession() {
      const { data } = await client.auth.getSession();
      const user = data.session?.user;
      return user === undefined ? null : { userId: user.id };
    },
    async signOut() {
      await client.auth.signOut();
    },
    async mfaStatus() {
      const result = await auth.mfaStatus();
      return result.ok ? { ok: true, data: result.data } : { ok: false, message: result.messageAr };
    },
    async enrollTotp() {
      const result = await auth.enrollTotp();
      return result.ok ? { ok: true, data: result.data } : { ok: false, message: result.messageAr };
    },
    async submitTotp(factorId, code) {
      const result = await auth.confirmTotp(factorId, code);
      return result.ok ? { ok: true } : { ok: false, message: result.messageAr };
    },
    createService(userId) {
      return createService(adminClient, userId);
    },
  };

  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <App deps={deps} />
    </StrictMode>,
  );
}

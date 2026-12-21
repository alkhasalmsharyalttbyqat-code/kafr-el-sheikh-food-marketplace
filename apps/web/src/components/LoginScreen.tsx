import { useState } from 'react';
import { t } from '@kfs/shared';

export interface LoginScreenProps {
  readonly onSubmit: (
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; message?: string }>;
}

export function LoginScreen({ onSubmit }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await onSubmit(email.trim(), password);
    setBusy(false);
    if (!result.ok) setError(result.message ?? t('common.error'));
  }

  return (
    <main className="auth">
      <form className="auth__card" onSubmit={submit} aria-label={t('merchant.login.title')}>
        <h1 className="auth__title">{t('merchant.login.title')}</h1>

        <label className="field">
          <span>{t('merchant.login.email')}</span>
          <input
            type="email"
            dir="ltr"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>

        <label className="field">
          <span>{t('merchant.login.password')}</span>
          <input
            type="password"
            dir="ltr"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>

        {error !== null && (
          <p className="alert alert--error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? t('merchant.login.submitting') : t('merchant.login.submit')}
        </button>
      </form>
    </main>
  );
}

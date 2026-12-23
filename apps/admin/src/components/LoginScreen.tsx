import { useState } from 'react';
import { t } from '@kfs/shared';

export function LoginScreen({
  onSubmit,
  submitting,
  error,
}: {
  onSubmit: (email: string, password: string) => void;
  submitting: boolean;
  error: string | null;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <main className="auth">
      <form
        className="auth__card"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(email.trim(), password);
        }}
      >
        <h1 className="auth__title">{t('admin.login.title')}</h1>
        <p className="auth__hint">{t('admin.login.hint')}</p>

        <label className="field">
          <span className="field__label">{t('merchant.login.email')}</span>
          <input
            className="field__input"
            type="email"
            name="email"
            autoComplete="username"
            dir="ltr"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <label className="field">
          <span className="field__label">{t('merchant.login.password')}</span>
          <input
            className="field__input"
            type="password"
            name="password"
            autoComplete="current-password"
            dir="ltr"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>

        {error !== null && (
          <p className="alert alert--error" role="alert">
            {error}
          </p>
        )}

        <button className="button button--primary" type="submit" disabled={submitting}>
          {submitting ? t('merchant.login.submitting') : t('merchant.login.submit')}
        </button>
      </form>
    </main>
  );
}

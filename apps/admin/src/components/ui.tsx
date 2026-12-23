import type { ReactNode } from 'react';
import { formatNumber, t, type TranslationKey } from '@kfs/shared';

export function Section({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="section">
      <header className="section__header">
        <h2 className="section__title">{title}</h2>
        {actions !== undefined && <div className="section__actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <p className="empty" role="status">
      {message}
    </p>
  );
}

export function Loading({ label = t('common.loading') }: { label?: string }) {
  return (
    <p className="loading" role="status">
      {label}
    </p>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p className="alert alert--error" role="alert">
      {message}
    </p>
  );
}

export function Badge({ tone, children }: { tone: 'ok' | 'warn' | 'muted'; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="stat">
      <span className="stat__label">{label}</span>
      <strong className="stat__value">{value}</strong>
      {hint !== undefined && <span className="stat__hint">{hint}</span>}
    </div>
  );
}

export function Table({ headers, children }: { headers: readonly string[]; children: ReactNode }) {
  return (
    <div className="tableWrap">
      <table className="table">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Money({ piastres }: { piastres: number }) {
  const whole = Math.trunc(piastres / 100);
  const fraction = String(Math.abs(piastres % 100)).padStart(2, '0');
  return (
    <span className="money" dir="ltr">
      {formatNumber(whole)}.{fraction} ج.م
    </span>
  );
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
      {error !== undefined && <span className="field__error">{t(error as TranslationKey)}</span>}
    </label>
  );
}

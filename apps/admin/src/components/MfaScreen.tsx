import { useState } from 'react';
import { t } from '@kfs/shared';
import type { MfaStep } from '@kfs/admin';

export interface EnrolledFactor {
  readonly factorId: string;
  readonly qrCode: string;
  readonly secret: string;
}

export function MfaScreen({
  step,
  factorId,
  enrollment,
  onEnroll,
  onSubmitCode,
  submitting,
  error,
}: {
  step: Extract<MfaStep, 'enroll' | 'challenge'>;
  /** The verified factor to challenge; null until enrollment produces one. */
  factorId: string | null;
  enrollment: EnrolledFactor | null;
  onEnroll: () => void;
  onSubmitCode: (factorId: string, code: string) => void;
  submitting: boolean;
  error: string | null;
}) {
  const [code, setCode] = useState('');
  const activeFactor = enrollment?.factorId ?? factorId;

  return (
    <main className="auth">
      <section className="auth__card">
        <h1 className="auth__title">
          {step === 'enroll' ? t('admin.mfa.enrollTitle') : t('admin.mfa.title')}
        </h1>
        <p className="auth__hint">{t('admin.mfa.enrollHint')}</p>

        {step === 'enroll' && enrollment === null && (
          <button className="button button--primary" type="button" onClick={onEnroll}>
            {t('admin.mfa.enrollTitle')}
          </button>
        )}

        {enrollment !== null && (
          <div className="mfa">
            <img className="mfa__qr" src={enrollment.qrCode} alt={t('admin.mfa.title')} />
            <p className="mfa__secret" dir="ltr">
              <span className="field__label">{t('admin.mfa.secret')}</span>
              <code>{enrollment.secret}</code>
            </p>
          </div>
        )}

        {activeFactor !== null && (
          <form
            className="mfa__form"
            onSubmit={(event) => {
              event.preventDefault();
              if (activeFactor === null) return;
              onSubmitCode(activeFactor, code.trim());
            }}
          >
            <label className="field">
              <span className="field__label">{t('admin.mfa.code')}</span>
              <input
                className="field__input"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                dir="ltr"
                name="totp"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                required
              />
            </label>

            {error !== null && (
              <p className="alert alert--error" role="alert">
                {error}
              </p>
            )}

            <button className="button button--primary" type="submit" disabled={submitting}>
              {submitting ? t('admin.mfa.submitting') : t('admin.mfa.verify')}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

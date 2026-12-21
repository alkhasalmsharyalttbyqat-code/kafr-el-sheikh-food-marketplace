import { useEffect, useMemo, useState } from 'react';
import type {
  MerchantOrder,
  MerchantOrdersService,
  OrderContact,
  OrderDetails,
  OrderStatus,
} from '@kfs/orders';
import { merchantActions } from '@kfs/orders';
import { formatEGP, statusLabel, t } from '@kfs/shared';
import type { ActionResult } from '../hooks/useMerchantBoard';
import { StatusBadge } from './StatusBadge';

export interface OrderDetailsPanelProps {
  readonly order: MerchantOrder;
  readonly service: MerchantOrdersService;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onChangeStatus: (status: OrderStatus, note?: string) => Promise<ActionResult>;
  readonly onCancel: (reason: string) => Promise<ActionResult>;
}

export function OrderDetailsPanel({
  order,
  service,
  busy,
  onClose,
  onChangeStatus,
  onCancel,
}: OrderDetailsPanelProps) {
  const [details, setDetails] = useState<OrderDetails | null>(null);
  const [contact, setContact] = useState<OrderContact | null>(null);
  const [contactFailed, setContactFailed] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [pendingReasonFor, setPendingReasonFor] = useState<OrderStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setContact(null);
    setContactFailed(false);
    setLoadError(null);

    void (async () => {
      const result = await service.loadDetails(order.id);
      if (cancelled) return;
      if (result.ok) setDetails(result.data);
      else setLoadError(result.messageAr);
    })();

    void (async () => {
      const result = await service.loadContact(order.id);
      if (cancelled) return;
      if (result.ok) setContact(result.data);
      else setContactFailed(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [order.id, service]);

  const actions = useMemo(() => merchantActions(order.status), [order.status]);

  async function run(action: () => Promise<ActionResult>) {
    setActionError(null);
    const result = await action();
    if (!result.ok) {
      setActionError(result.message ?? t('merchant.error.action'));
      return;
    }
    setReason('');
    setPendingReasonFor(null);
  }

  function press(status: OrderStatus) {
    const definition = actions.find((action) => action.status === status);
    if (definition?.requiresReason === true) {
      setPendingReasonFor(status);
      return;
    }
    void run(() => onChangeStatus(status));
  }

  const requiresReason = pendingReasonFor !== null;
  const reasonReady = reason.trim().length >= 3;

  return (
    <div className="overlay" role="presentation" onClick={onClose}>
      <section
        className="panel"
        role="dialog"
        aria-modal="true"
        aria-label={t('merchant.order.details')}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="panel__head">
          <div>
            <h2 className="panel__title">{order.orderNumber}</h2>
            <StatusBadge status={order.status} />
          </div>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {t('merchant.order.close')}
          </button>
        </header>

        {loadError !== null && <p className="alert alert--error">{loadError}</p>}

        {details === null && loadError === null && (
          <p className="panel__loading">{t('common.loading')}</p>
        )}

        {details !== null && (
          <>
            <ul className="lines">
              {details.lines.map((line) => (
                <li key={line.id} className="line">
                  <div className="line__row">
                    <span className="line__qty">×{line.quantity}</span>
                    <span className="line__name">{line.name}</span>
                    <span className="line__total">{formatEGP(line.lineTotalPiastres)}</span>
                  </div>
                  {line.options.length > 0 && (
                    <ul className="line__options">
                      {line.options.map((option) => (
                        <li key={option.id}>
                          {option.name}
                          {option.priceDeltaPiastres > 0
                            ? ` (+${formatEGP(option.priceDeltaPiastres)})`
                            : ''}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>

            <dl className="totals">
              <div>
                <dt>{t('merchant.order.subtotal')}</dt>
                <dd>{formatEGP(details.order.subtotalPiastres)}</dd>
              </div>
              <div>
                <dt>{t('merchant.order.fee')}</dt>
                <dd>{formatEGP(details.order.deliveryFeePiastres)}</dd>
              </div>
              {details.order.discountPiastres > 0 && (
                <div>
                  <dt>{t('merchant.order.discount')}</dt>
                  <dd>-{formatEGP(details.order.discountPiastres)}</dd>
                </div>
              )}
              <div className="totals__grand">
                <dt>{t('merchant.order.total')}</dt>
                <dd>{formatEGP(details.order.totalPiastres)}</dd>
              </div>
            </dl>

            <section className="block">
              <h3>{t('merchant.order.address')}</h3>
              <p>{details.order.address.text}</p>
              {details.order.address.details !== null && <p>{details.order.address.details}</p>}
            </section>

            <section className="block">
              <h3>{t('merchant.order.contact')}</h3>
              {contactFailed ? (
                <p className="muted">{t('merchant.toast.contactFailed')}</p>
              ) : (
                <p>
                  {contact?.fullName ?? '—'}
                  {contact?.phone !== null && contact?.phone !== undefined ? (
                    <a className="phone" href={`tel:${contact.phone}`} dir="ltr">
                      {contact.phone}
                    </a>
                  ) : (
                    <span className="muted"> {t('merchant.order.noPhone')}</span>
                  )}
                </p>
              )}
            </section>

            {details.order.customerNote !== null && (
              <section className="block">
                <h3>{t('merchant.order.note')}</h3>
                <p>{details.order.customerNote}</p>
              </section>
            )}

            <section className="block">
              <h3>{t('merchant.order.timeline')}</h3>
              <ol className="timeline">
                {details.timeline.map((entry) => (
                  <li key={entry.id}>
                    <span className="timeline__status">{statusLabel(entry.toStatus)}</span>
                    <time className="timeline__time" dir="ltr">
                      {new Date(entry.at).toLocaleTimeString('ar-EG-u-nu-latn', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                    {entry.note !== null && <span className="timeline__note">{entry.note}</span>}
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}

        {actionError !== null && (
          <p className="alert alert--error" role="alert">
            {actionError}
          </p>
        )}

        <footer className="panel__actions">
          {actions.length === 0 && <p className="muted">{t('merchant.order.noActions')}</p>}

          {actions.map((action) => (
            <button
              key={action.status}
              type="button"
              className={`btn ${action.tone === 'danger' ? 'btn--danger' : 'btn--primary'}`}
              disabled={busy || requiresReason}
              onClick={() => press(action.status)}
            >
              {action.label}
            </button>
          ))}
        </footer>

        {pendingReasonFor !== null && (
          <form
            className="reason"
            onSubmit={(event) => {
              event.preventDefault();
              if (!reasonReady) return;
              const target = pendingReasonFor;
              void run(() =>
                target === 'cancelled' ? onCancel(reason) : onChangeStatus(target, reason),
              );
            }}
          >
            <label className="reason__label" htmlFor="cancel-reason">
              {t('merchant.order.reason')}
            </label>
            <textarea
              id="cancel-reason"
              className="reason__input"
              value={reason}
              maxLength={300}
              rows={3}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t('merchant.order.reasonHint')}
            />
            <div className="reason__actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setPendingReasonFor(null);
                  setReason('');
                }}
              >
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn btn--danger" disabled={!reasonReady || busy}>
                {t('merchant.order.confirmCancel')}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

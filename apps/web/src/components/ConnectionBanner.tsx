import { t } from '@kfs/shared';
import type { ConnectionSnapshot } from '@kfs/orders';

const LABELS = {
  live: 'merchant.connection.live',
  connecting: 'merchant.connection.connecting',
  reconnecting: 'merchant.connection.reconnecting',
  offline: 'merchant.connection.offline',
} as const;

export function ConnectionBanner({ snapshot }: { snapshot: ConnectionSnapshot }) {
  const tone =
    snapshot.state === 'live' ? 'live' : snapshot.state === 'offline' ? 'offline' : 'waiting';

  return (
    <p className={`connection connection--${tone}`} role="status" aria-live="polite">
      <span className="connection__dot" aria-hidden="true" />
      {t(LABELS[snapshot.state])}
    </p>
  );
}

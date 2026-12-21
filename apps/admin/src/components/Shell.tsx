import type { ReactNode } from 'react';
import { t } from '@kfs/shared';
import type { AdminIdentity, CityRow } from '@kfs/admin';

export type ScreenKey =
  'overview' | 'geography' | 'restaurants' | 'orders' | 'coupons' | 'users' | 'audit' | 'settings';

const NAV: readonly { key: ScreenKey; label: string }[] = [
  { key: 'overview', label: t('admin.nav.overview') },
  { key: 'geography', label: t('admin.nav.geography') },
  { key: 'restaurants', label: t('admin.nav.restaurants') },
  { key: 'orders', label: t('admin.nav.orders') },
  { key: 'coupons', label: t('admin.nav.coupons') },
  { key: 'users', label: t('admin.nav.users') },
  { key: 'audit', label: t('admin.nav.audit') },
  { key: 'settings', label: t('admin.nav.settings') },
];

export function Shell({
  identity,
  cityName,
  cities,
  cityId,
  active,
  onNavigate,
  onSelectCity,
  onSignOut,
  children,
}: {
  identity: AdminIdentity;
  cityName: string | null;
  cities: readonly CityRow[];
  cityId: string;
  active: ScreenKey;
  onNavigate: (key: ScreenKey) => void;
  onSelectCity: (cityId: string) => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar__identity">
          <h1 className="topbar__name">{t('admin.app.name')}</h1>
          <span className="topbar__role">
            {identity.role === 'super_admin'
              ? t('admin.session.allCities')
              : t('admin.session.city', { city: cityName ?? '—' })}
          </span>
        </div>
        <div className="topbar__actions">
          {identity.role === 'super_admin' && cities.length > 1 && (
            <select
              className="field__input field__input--inline"
              value={cityId}
              onChange={(event) => onSelectCity(event.target.value)}
              aria-label={t('admin.nav.geography')}
            >
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.nameAr}
                </option>
              ))}
            </select>
          )}
          <button className="button button--ghost" type="button" onClick={onSignOut}>
            {t('admin.logout')}
          </button>
        </div>
      </header>

      <div className="layout">
        <nav className="sidebar" aria-label={t('admin.app.name')}>
          {NAV.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sidebar__item${item.key === active ? ' sidebar__item--active' : ''}`}
              aria-current={item.key === active ? 'page' : undefined}
              onClick={() => onNavigate(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <main className="content">{children}</main>
      </div>
    </div>
  );
}

import type { RestaurantSummary } from '@kfs/orders';
import { t } from '@kfs/shared';

const ROLE_LABELS = {
  owner: 'merchant.role.owner',
  manager: 'merchant.role.manager',
  staff: 'merchant.role.staff',
} as const;

export interface RestaurantPickerProps {
  readonly restaurants: readonly RestaurantSummary[];
  readonly onPick: (restaurantId: string) => void;
}

export function RestaurantPicker({ restaurants, onPick }: RestaurantPickerProps) {
  return (
    <main className="auth">
      <div className="auth__card">
        <h1 className="auth__title">{t('merchant.picker.title')}</h1>
        <ul className="picker">
          {restaurants.map((restaurant) => (
            <li key={restaurant.id}>
              <button type="button" className="picker__item" onClick={() => onPick(restaurant.id)}>
                <span className="picker__name">{restaurant.name}</span>
                <span className="picker__role">{t(ROLE_LABELS[restaurant.role])}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}

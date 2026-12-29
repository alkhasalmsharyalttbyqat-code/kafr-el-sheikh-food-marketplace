import { render, screen } from '@testing-library/react-native';
import { formatEGP, t } from '@kfs/shared';

import { availabilityOf, minOrderOf, RestaurantCard } from './RestaurantCard';
import { restaurantRow, ZONE_ID } from '../test/fixtures';

describe('availabilityOf', () => {
  it('reports a restaurant without zone pricing as not serving the zone', () => {
    const row = restaurantRow({ delivery_fee_piastres: null });
    expect(availabilityOf(row, ZONE_ID)).toBe('unserved');
  });

  it('ignores the zone when the customer has not chosen one', () => {
    expect(availabilityOf(restaurantRow({ delivery_fee_piastres: null }))).toBe('open');
  });

  it('puts a paused restaurant above an open one', () => {
    expect(availabilityOf(restaurantRow({ is_accepting_orders: false }), ZONE_ID)).toBe('paused');
  });

  it('says unscheduled when the restaurant never set opening hours', () => {
    expect(availabilityOf(restaurantRow({ has_schedule: false }), ZONE_ID)).toBe('unscheduled');
  });

  it('reports a scheduled restaurant outside its hours as closed', () => {
    expect(availabilityOf(restaurantRow({ is_open_now: false }), ZONE_ID)).toBe('closed');
  });
});

describe('minOrderOf', () => {
  it('keeps the restaurant minimum when the zone does not raise it', () => {
    expect(minOrderOf(restaurantRow({ min_order_piastres: 5000 }))).toBe(5000);
  });

  it('takes the zone minimum when it is higher', () => {
    const row = restaurantRow({ min_order_piastres: 5000, zone_min_order_piastres: 8000 });
    expect(minOrderOf(row)).toBe(8000);
  });
});

describe('RestaurantCard', () => {
  it('shows the zone fee and not the city one', async () => {
    await render(
      <RestaurantCard
        restaurant={restaurantRow({ delivery_fee_piastres: 2200 })}
        zoneId={ZONE_ID}
      />,
    );

    expect(
      screen.getByText(t('customer.restaurant.deliveryFee', { amount: formatEGP(2200) })),
    ).toBeTruthy();
    expect(screen.getByText(t('customer.restaurant.open'))).toBeTruthy();
  });

  it('prints a free delivery zone as free instead of a zero fee', async () => {
    await render(
      <RestaurantCard restaurant={restaurantRow({ delivery_fee_piastres: 0 })} zoneId={ZONE_ID} />,
    );

    expect(screen.getByText(t('customer.restaurant.freeDelivery'))).toBeTruthy();
  });

  it('hides the fee and the ETA when the restaurant does not serve the zone', async () => {
    await render(
      <RestaurantCard
        restaurant={restaurantRow({ delivery_fee_piastres: null })}
        zoneId={ZONE_ID}
      />,
    );

    expect(screen.getByText(t('customer.restaurant.unserved'))).toBeTruthy();
    expect(screen.queryByText(t('customer.restaurant.freeDelivery'))).toBeNull();
    expect(screen.queryByText(t('customer.restaurant.eta', { count: '30' }))).toBeNull();
  });

  it('shows the effective minimum order, not the restaurant floor', async () => {
    await render(
      <RestaurantCard
        restaurant={restaurantRow({ min_order_piastres: 5000, zone_min_order_piastres: 8000 })}
        zoneId={ZONE_ID}
      />,
    );

    expect(
      screen.getByText(t('customer.restaurant.minOrder', { amount: formatEGP(8000) })),
    ).toBeTruthy();
  });
});

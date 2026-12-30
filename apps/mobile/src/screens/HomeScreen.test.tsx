import { createCatalogService, type CatalogGateway } from '@kfs/catalog';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { t } from '@kfs/shared';

import { HomeScreen } from './HomeScreen';
import { CITY_ID, fakeGateway, page, restaurantRow, ZONE_ID, ZONE_ID_2 } from '../test/fixtures';

// The shared CI runner also runs the web suites; a cold first render of the
// virtualised list can take longer than Jest's five-second default there.
jest.setTimeout(15_000);

function serviceWith(overrides: Partial<CatalogGateway>) {
  return createCatalogService(fakeGateway(overrides));
}

describe('HomeScreen', () => {
  it('shows the feed once the first page arrives', async () => {
    const service = serviceWith({ listCityRestaurants: async () => page(3) });
    await render(<HomeScreen service={service} cityId={CITY_ID} />);

    await waitFor(() => expect(screen.getByTestId('home-list')).toBeTruthy());
    expect(screen.getByText('مطعم 1')).toBeTruthy();
    expect(screen.getByText('3 مطعم')).toBeTruthy();
  });

  it('offers a retry when the feed fails', async () => {
    let calls = 0;
    const service = serviceWith({
      listCityRestaurants: async () => {
        calls += 1;
        if (calls === 1) throw new Error('Failed to fetch');
        return page(2);
      },
    });

    await render(<HomeScreen service={service} cityId={CITY_ID} />);

    await waitFor(() => expect(screen.getByTestId('home-error')).toBeTruthy());
    expect(screen.getByText('تعذّر الاتصال بالشبكة. تحقّق من الإنترنت وأعد المحاولة.')).toBeTruthy();

    fireEvent.press(screen.getByText('إعادة المحاولة'));

    await waitFor(() => expect(screen.getByTestId('home-list')).toBeTruthy());
    expect(calls).toBe(2);
  });

  it('says so when the city has no restaurants', async () => {
    const service = serviceWith({ listCityRestaurants: async () => [] });
    await render(<HomeScreen service={service} cityId={CITY_ID} />);

    await waitFor(() => expect(screen.getByTestId('home-empty')).toBeTruthy());
    expect(screen.getByText('لا توجد مطاعم متاحة الآن')).toBeTruthy();
  });

  it('marks a closed restaurant and hides its ETA', async () => {
    const service = serviceWith({
      listCityRestaurants: async () => [
        restaurantRow({ slug: 'closed-shop', name_ar: 'مطعم مغلق', is_open_now: false }),
      ],
    });
    await render(<HomeScreen service={service} cityId={CITY_ID} />);

    await waitFor(() => expect(screen.getByText('مطعم مغلق')).toBeTruthy());
    expect(screen.getByText('مغلق الآن')).toBeTruthy();
    expect(screen.queryByText('خلال 30 دقيقة')).toBeNull();
  });

  it('marks a restaurant that stopped accepting orders as paused', async () => {
    const service = serviceWith({
      listCityRestaurants: async () => [
        restaurantRow({ is_accepting_orders: false, is_open_now: true }),
      ],
    });
    await render(<HomeScreen service={service} cityId={CITY_ID} />);

    await waitFor(() => expect(screen.getByText('لا يستقبل طلبات الآن')).toBeTruthy());
  });

  it('shows the price floor and the delivery fee in Egyptian pounds', async () => {
    const service = serviceWith({ listCityRestaurants: async () => [restaurantRow()] });
    await render(<HomeScreen service={service} cityId={CITY_ID} />);

    await waitFor(() => expect(screen.getByText('أقل طلب 50.00 ج.م')).toBeTruthy());
    expect(screen.getByText('التوصيل 15.00 ج.م')).toBeTruthy();
    expect(screen.getByText('خلال 30 دقيقة')).toBeTruthy();
  });

  it('keeps the list and retries the same page when the next page fails', async () => {
    const listCityRestaurants = jest.fn(async (input: { cursor: string | null }) => {
      if (input.cursor === null) return page(12, 'bb22');
      throw new Error('Failed to fetch');
    });
    const service = serviceWith({ listCityRestaurants });

    await render(<HomeScreen service={service} cityId={CITY_ID} />);

    await waitFor(() => expect(screen.getByText('مطعم 1')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByText('عرض المطاعم الأخرى'));
    });

    const retry = await screen.findByTestId('home-more-error');
    expect(retry).toBeTruthy();
    expect(screen.getByText('12 مطعم')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText(t('customer.home.retry')));
    });
    expect(listCityRestaurants).toHaveBeenCalledTimes(3);
    expect(listCityRestaurants).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: 'bb22' }),
    );
  });

  it('appends the next page when the customer asks for more', async () => {
    const service = serviceWith({
      listCityRestaurants: async (input) =>
        input.cursor === null
          ? page(12, 'bb22')
          : [
              restaurantRow({
                id: 'f1000000-0000-0000-0000-000000000099',
                slug: 'third-shop',
                name_ar: 'مطعم ثالث',
              }),
            ],
    });

    await render(<HomeScreen service={service} cityId={CITY_ID} />);

    await waitFor(() => expect(screen.getByText('مطعم 1')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByText('عرض المطاعم الأخرى'));
    });

    // FlatList virtualises past the first window, so the count is the observable effect.
    await waitFor(() => expect(screen.getByText('13 مطعم')).toBeTruthy());
    expect(screen.getByText('هذه كل المطاعم المتاحة في منطقتك')).toBeTruthy();
  });

  it('uses the higher of the restaurant and zone minimums', async () => {
    const service = serviceWith({
      listCityRestaurants: async () => [restaurantRow({ zone_min_order_piastres: 7000 })],
    });
    await render(<HomeScreen service={service} cityId={CITY_ID} zoneId={ZONE_ID} />);

    await waitFor(() => expect(screen.getByText('أقل طلب 70.00 ج.م')).toBeTruthy());
    expect(screen.getByText('التوصيل 15.00 ج.م')).toBeTruthy();
  });

  it('marks zero delivery as free and never calls an unknown fee free', async () => {
    const service = serviceWith({
      listCityRestaurants: async () => [
        restaurantRow({ slug: 'free-shop', name_ar: 'مطعم توصيل مجاني', delivery_fee_piastres: 0 }),
        restaurantRow({
          id: 'f1000000-0000-0000-0000-000000000077',
          slug: 'unknown-fee',
          name_ar: 'مطعم رسوم غير معروفة',
          delivery_fee_piastres: null,
        }),
      ],
    });
    await render(<HomeScreen service={service} cityId={CITY_ID} zoneId={ZONE_ID} />);

    await waitFor(() => expect(screen.getByText('مطعم توصيل مجاني')).toBeTruthy());
    expect(screen.getByText('توصيل مجاني')).toBeTruthy();
    expect(screen.getAllByText('توصيل مجاني')).toHaveLength(1);
    expect(screen.getByText('لا يخدم منطقتك')).toBeTruthy();
    expect(screen.queryByText(/^التوصيل /)).toBeNull();
  });

  it('names the confirmed zone and lets the customer change it', async () => {
    const onChangeZone = jest.fn();
    const service = serviceWith({ listCityRestaurants: async () => page(1) });

    await render(
      <HomeScreen
        service={service}
        cityId={CITY_ID}
        zoneId={ZONE_ID}
        zoneName="وسط المدينة"
        cityName="كفر الشيخ"
        onChangeZone={onChangeZone}
      />,
    );

    await waitFor(() => expect(screen.getByTestId('home-list')).toBeTruthy());
    expect(screen.getByText('التوصيل إلى: وسط المدينة')).toBeTruthy();
    expect(screen.getByText('مطاعم كفر الشيخ')).toBeTruthy();

    fireEvent.press(screen.getByTestId('home-change-zone'));
    expect(onChangeZone).toHaveBeenCalledTimes(1);
  });

  it('shows a static skeleton while the first page is in flight', async () => {
    const gate: { release: (() => void) | null } = { release: null };
    const service = serviceWith({
      listCityRestaurants: async () => {
        await new Promise<void>((resolve) => {
          gate.release = resolve;
        });
        return page(2);
      },
    });

    await render(<HomeScreen service={service} cityId={CITY_ID} zoneId={ZONE_ID} />);

    expect(screen.getByTestId('home-loading')).toBeTruthy();
    expect(screen.getByTestId('home-skeleton')).toBeTruthy();

    gate.release?.();
    await waitFor(() => expect(screen.getByTestId('home-list')).toBeTruthy());
    expect(screen.queryByTestId('home-skeleton')).toBeNull();
  });

  it('drops the previous zone rows as soon as the location changes', async () => {
    const gate: { release: (() => void) | null } = { release: null };
    const listCityRestaurants = jest.fn(async (input: { zoneId: string | null }) => {
      if (input.zoneId === ZONE_ID) {
        return [
          restaurantRow({
            slug: 'old-zone-shop',
            name_ar: 'مطعم المنطقة القديمة',
          }),
        ];
      }
      await new Promise<void>((resolve) => {
        gate.release = resolve;
      });
      return [
        restaurantRow({
          id: 'f1000000-0000-0000-0000-000000000088',
          slug: 'new-zone-shop',
          name_ar: 'مطعم المنطقة الجديدة',
        }),
      ];
    });
    const service = serviceWith({ listCityRestaurants });

    const view = await render(<HomeScreen service={service} cityId={CITY_ID} zoneId={ZONE_ID} />);
    await waitFor(() => expect(screen.getByText('مطعم المنطقة القديمة')).toBeTruthy());

    await view.rerender(<HomeScreen service={service} cityId={CITY_ID} zoneId={ZONE_ID_2} />);

    expect(screen.queryByText('مطعم المنطقة القديمة')).toBeNull();
    expect(screen.getByTestId('home-loading')).toBeTruthy();

    gate.release?.();
    await waitFor(() => expect(screen.getByText('مطعم المنطقة الجديدة')).toBeTruthy());
    expect(screen.queryByText('مطعم المنطقة القديمة')).toBeNull();
    expect(listCityRestaurants).toHaveBeenLastCalledWith(
      expect.objectContaining({ cityId: CITY_ID, zoneId: ZONE_ID_2 }),
    );
  });
});

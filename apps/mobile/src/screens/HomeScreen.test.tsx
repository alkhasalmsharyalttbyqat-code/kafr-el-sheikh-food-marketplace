import { createCatalogService, type CatalogGateway } from '@kfs/catalog';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { t } from '@kfs/shared';

import { HomeScreen } from './HomeScreen';
import { CITY_ID, fakeGateway, page, restaurantRow } from '../test/fixtures';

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
});

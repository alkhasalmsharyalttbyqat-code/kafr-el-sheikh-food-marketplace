import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { t } from '@kfs/shared';

import App from './App';
import { CITY_ID, locationRows, page, restaurantRow, ZONE_ID, ZONE_ID_2 } from './test/fixtures';

// The shared CI runner also runs the web suites; a cold first render of the
// virtualised list can take longer than Jest's five-second default there.
jest.setTimeout(15_000);

/**
 * The composition root runs against a fake Supabase client, so env parsing,
 * the location directory, the picker, the catalog gateway and the feed are all
 * the real implementations.
 */
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockCreateClient = jest.fn(() => ({ rpc: mockRpc, from: mockFrom }));

jest.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => mockCreateClient(...(args as [])),
}));

const ANON_KEY = [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ role: 'anon', iss: 'supabase' })).toString('base64url'),
  'signature',
].join('.');

function withConfig(): void {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = ANON_KEY;
  process.env.EXPO_PUBLIC_CITY_CODE = 'kafr-el-sheikh';
}

function withoutConfig(): void {
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.EXPO_PUBLIC_CITY_CODE;
}

function restaurantCalls(): unknown[][] {
  return mockRpc.mock.calls.filter(([name]) => name === 'list_city_restaurants');
}

async function confirmZone(zoneId: string): Promise<void> {
  fireEvent.press(screen.getByTestId(`zone-${zoneId}`));
  await waitFor(() =>
    expect(screen.getByTestId('location-confirm').props.accessibilityState).toEqual({
      disabled: false,
    }),
  );
  fireEvent.press(screen.getByTestId('location-confirm'));
}

async function chooseZone(zoneId: string = ZONE_ID): Promise<void> {
  fireEvent.press(await screen.findByTestId('governorate-kafr-el-sheikh'));
  await screen.findByTestId('location-zones');
  await confirmZone(zoneId);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCreateClient.mockImplementation(() => ({ rpc: mockRpc, from: mockFrom }));
  mockRpc.mockImplementation(async (name: string) => {
    if (name === 'list_public_locations') return { data: locationRows(), error: null };
    return { data: page(2), error: null };
  });
});

describe('App', () => {
  it('shows the configuration error instead of a white screen', async () => {
    withoutConfig();
    await render(<App />);

    expect(await screen.findByTestId('config-error')).toBeTruthy();
    expect(screen.getByText(t('customer.config.error.title'))).toBeTruthy();
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it('asks for the location first and only loads the feed after confirm', async () => {
    withConfig();
    await render(<App />);

    expect(await screen.findByTestId('location-governorates')).toBeTruthy();
    expect(restaurantCalls()).toHaveLength(0);

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');
    fireEvent.press(screen.getByTestId(`zone-${ZONE_ID}`));
    await screen.findByText(t('customer.location.selected'));

    expect(restaurantCalls()).toHaveLength(0);

    fireEvent.press(screen.getByTestId('location-confirm'));

    expect(await screen.findByText('مطعم 1')).toBeTruthy();
    expect(restaurantCalls()[0]?.[1]).toEqual({
      p_city: CITY_ID,
      p_zone: ZONE_ID,
      p_limit: 12,
      p_cursor: null,
    });
  });

  it('lets the customer switch zones from the feed header', async () => {
    withConfig();
    mockRpc.mockImplementation(async (name: string, args?: { p_zone?: string }) => {
      if (name === 'list_public_locations') return { data: locationRows(), error: null };
      if (args?.p_zone === ZONE_ID) {
        return {
          data: [restaurantRow({ slug: 'old-zone-shop', name_ar: 'مطعم المنطقة القديمة' })],
          error: null,
        };
      }
      return {
        data: [
          restaurantRow({
            id: 'f1000000-0000-0000-0000-000000000088',
            slug: 'new-zone-shop',
            name_ar: 'مطعم المنطقة الجديدة',
          }),
        ],
        error: null,
      };
    });

    await render(<App />);
    await chooseZone();
    await screen.findByText('مطعم المنطقة القديمة');

    fireEvent.press(screen.getByTestId('home-change-zone'));
    await screen.findByTestId('location-governorates');
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');
    await confirmZone(ZONE_ID_2);

    await waitFor(() => expect(screen.getByText('مطعم المنطقة الجديدة')).toBeTruthy());
    expect(screen.queryByText('مطعم المنطقة القديمة')).toBeNull();
    expect(restaurantCalls().at(-1)?.[1]).toEqual(expect.objectContaining({ p_zone: ZONE_ID_2 }));
  });

  it('restores the confirmed zone when the picker is cancelled', async () => {
    withConfig();
    await render(<App />);
    await chooseZone();
    await screen.findByText('مطعم 1');

    fireEvent.press(screen.getByTestId('home-change-zone'));
    await screen.findByTestId('location-governorates');
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');
    fireEvent.press(screen.getByTestId(`zone-${ZONE_ID_2}`));
    await screen.findByText(t('customer.location.selected'));
    fireEvent.press(screen.getByTestId('location-cancel'));

    await waitFor(() =>
      expect(restaurantCalls().at(-1)?.[1]).toEqual(expect.objectContaining({ p_zone: ZONE_ID })),
    );
  });

  it('offers a retry when the directory cannot be reached on first run', async () => {
    withConfig();
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'list_public_locations') throw { message: 'Failed to fetch' };
      return { data: page(1), error: null };
    });

    await render(<App />);
    expect(await screen.findByTestId('location-error')).toBeTruthy();

    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'list_public_locations') return { data: locationRows(), error: null };
      return { data: page(1), error: null };
    });
    await act(async () => {
      fireEvent.press(screen.getByText(t('customer.home.retry')));
    });

    expect(await screen.findByTestId('location-governorates')).toBeTruthy();
  });

  it('surfaces a first-page failure and retries it', async () => {
    withConfig();
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'list_public_locations') return { data: locationRows(), error: null };
      return { data: null, error: { message: 'Failed to fetch' } };
    });

    await render(<App />);
    await chooseZone();
    expect(await screen.findByTestId('home-error')).toBeTruthy();

    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'list_public_locations') return { data: locationRows(), error: null };
      return { data: page(2), error: null };
    });

    await act(async () => {
      fireEvent.press(screen.getByText(t('customer.home.retry')));
    });

    expect(await screen.findByText('مطعم 1')).toBeTruthy();
    expect(screen.queryByTestId('home-error')).toBeNull();
  });

  it('shows the empty state when the zone has no restaurants yet', async () => {
    withConfig();
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'list_public_locations') return { data: locationRows(), error: null };
      return { data: [], error: null };
    });

    await render(<App />);
    await chooseZone();

    expect(await screen.findByTestId('home-empty')).toBeTruthy();
    expect(screen.getByText(t('customer.home.empty.title'))).toBeTruthy();
  });

  it('does not persist the chosen location across a remount', async () => {
    withConfig();
    const first = await render(<App />);
    await chooseZone();
    await screen.findByText('مطعم 1');

    first.unmount();

    await render(<App />);
    expect(await screen.findByTestId('location-governorates')).toBeTruthy();
    expect(screen.queryByTestId('home-list')).toBeNull();
  });
});

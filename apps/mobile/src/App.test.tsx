import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { t } from '@kfs/shared';

import App from './App';
import { CITY_ID, locationRow, locationRows, page, ZONE_ID, ZONE_ID_2 } from './test/fixtures';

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

const mockSecureValues = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockSecureValues.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockSecureValues.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockSecureValues.delete(key);
  },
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

function storedLocation(zoneId: string): void {
  mockSecureValues.set(
    'kfs.customer.location.v1',
    JSON.stringify({
      version: 1,
      governorateId: '90000000-0000-0000-0000-000000000001',
      governorateNameAr: 'كفر الشيخ',
      cityId: CITY_ID,
      cityNameAr: 'كفر الشيخ',
      zoneId,
      zoneNameAr: 'منطقة محفوظة',
    }),
  );
}

function restaurantCalls(): unknown[][] {
  return mockRpc.mock.calls.filter(([name]) => name === 'list_city_restaurants');
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSecureValues.clear();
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

  it('asks for the location first, then loads the feed of the chosen zone', async () => {
    withConfig();
    await render(<App />);

    expect(await screen.findByTestId('location-governorates')).toBeTruthy();
    expect(restaurantCalls()).toHaveLength(0);

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');
    fireEvent.press(screen.getByTestId('zone-وسط المدينة'));

    expect(await screen.findByText('مطعم 1')).toBeTruthy();
    expect(restaurantCalls()[0]?.[1]).toEqual({
      p_city: CITY_ID,
      p_zone: ZONE_ID,
      p_limit: 12,
      p_cursor: null,
    });
  });

  it('remembers the chosen zone and skips the picker on relaunch', async () => {
    withConfig();
    storedLocation(ZONE_ID);
    await render(<App />);

    expect(await screen.findByText('مطعم 1')).toBeTruthy();
    expect(screen.queryByTestId('location-governorates')).toBeNull();
    expect(restaurantCalls()[0]?.[1]).toEqual(expect.objectContaining({ p_zone: ZONE_ID }));
  });

  it('asks again when the saved zone is no longer served', async () => {
    withConfig();
    const revokedZone = 'b1100000-0000-0000-0000-0000000000ff';
    storedLocation(revokedZone);
    // The app trusts the saved zone first; the server is what refuses it.
    mockRpc.mockImplementation(async (name: string, args?: { p_zone?: string }) => {
      if (name === 'list_public_locations') return { data: locationRows(), error: null };
      if (args?.p_zone === revokedZone) return { data: null, error: { message: 'ZONE_INVALID' } };
      return { data: page(2), error: null };
    });

    await render(<App />);

    expect(await screen.findByTestId('location-notice')).toBeTruthy();
    expect(screen.getByText(t('customer.location.stale'))).toBeTruthy();
    expect(screen.queryByTestId('home-list')).toBeNull();

    // And the customer recovers by picking a zone that is still served.
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');
    fireEvent.press(screen.getByTestId('zone-وسط المدينة'));

    expect(await screen.findByText('مطعم 1')).toBeTruthy();
    expect(restaurantCalls().at(-1)?.[1]).toEqual(expect.objectContaining({ p_zone: ZONE_ID }));
  });

  it('lets the customer switch zones from the feed header', async () => {
    withConfig();
    storedLocation(ZONE_ID);
    await render(<App />);

    await screen.findByText('مطعم 1');
    fireEvent.press(screen.getByTestId('home-change-zone'));

    fireEvent.press(await screen.findByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');
    fireEvent.press(screen.getByTestId('zone-حي الأربعين'));

    await waitFor(() =>
      expect(restaurantCalls().at(-1)?.[1]).toEqual(expect.objectContaining({ p_zone: ZONE_ID_2 })),
    );
  });

  it('keeps the feed when the directory request fails after a choice was made', async () => {
    withConfig();
    storedLocation(ZONE_ID);
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'list_public_locations') throw { message: 'Failed to fetch' };
      return { data: page(2), error: null };
    });

    await render(<App />);

    expect(await screen.findByText('مطعم 1')).toBeTruthy();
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
      if (name === 'list_public_locations') return { data: [locationRow()], error: null };
      return { data: page(1), error: null };
    });
    await act(async () => {
      fireEvent.press(screen.getByText(t('customer.home.retry')));
    });

    expect(await screen.findByTestId('location-governorates')).toBeTruthy();
  });

  it('surfaces a first-page failure and retries it', async () => {
    withConfig();
    storedLocation(ZONE_ID);
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'list_public_locations') return { data: locationRows(), error: null };
      return { data: null, error: { message: 'Failed to fetch' } };
    });

    await render(<App />);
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
    storedLocation(ZONE_ID);
    mockRpc.mockImplementation(async (name: string) => {
      if (name === 'list_public_locations') return { data: locationRows(), error: null };
      return { data: [], error: null };
    });

    await render(<App />);

    expect(await screen.findByTestId('home-empty')).toBeTruthy();
    expect(screen.getByText(t('customer.home.empty.title'))).toBeTruthy();
  });
});

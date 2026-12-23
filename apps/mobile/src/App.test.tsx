import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { t } from '@kfs/shared';

import App from './App';
import { CITY_ID, page } from './test/fixtures';

/**
 * The composition root is tested against a fake Supabase client, so the real
 * env parsing, city lookup, catalog gateway, hook and screen all run.
 */
const mockRpc = jest.fn();
const mockMaybeSingle = jest.fn();
const mockEq = jest.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = jest.fn(() => ({ eq: mockEq }));
const mockFrom = jest.fn(() => ({ select: mockSelect }));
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

beforeEach(() => {
  jest.clearAllMocks();
  mockCreateClient.mockImplementation(() => ({ rpc: mockRpc, from: mockFrom }));
  mockEq.mockImplementation(() => ({ maybeSingle: mockMaybeSingle }));
  mockSelect.mockImplementation(() => ({ eq: mockEq }));
  mockFrom.mockImplementation(() => ({ select: mockSelect }));
});

describe('App', () => {
  it('shows the configuration error instead of a white screen', async () => {
    withoutConfig();
    await render(<App />);

    expect(await screen.findByTestId('config-error')).toBeTruthy();
    expect(screen.getByText(t('customer.config.error.title'))).toBeTruthy();
    expect(mockCreateClient).not.toHaveBeenCalled();
  });

  it('resolves the city once and renders the home feed', async () => {
    withConfig();
    mockMaybeSingle.mockResolvedValue({ data: { id: CITY_ID }, error: null });
    mockRpc.mockResolvedValue({ data: page(2), error: null });
    await render(<App />);

    expect(await screen.findByText('مطعم 1')).toBeTruthy();
    expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('list_city_restaurants', {
      p_city: CITY_ID,
      p_zone: null,
      p_limit: 12,
      p_cursor: null,
    });
  });

  it('explains a city code that the database does not know', async () => {
    withConfig();
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    await render(<App />);

    expect(await screen.findByTestId('city-error')).toBeTruthy();
    expect(screen.getByText(t('customer.city.missing'))).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('never repeats the city lookup while the city is missing', async () => {
    withConfig();
    mockMaybeSingle.mockResolvedValue({ data: null, error: null });
    await render(<App />);

    await screen.findByTestId('city-error');
    expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('reports a city lookup failure as a network problem', async () => {
    withConfig();
    mockMaybeSingle.mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } });
    await render(<App />);

    expect(await screen.findByTestId('city-error')).toBeTruthy();
    expect(screen.getByText(t('error.customer.network'))).toBeTruthy();
  });

  it('surfaces a first-page failure and retries it', async () => {
    withConfig();
    mockMaybeSingle.mockResolvedValue({ data: { id: CITY_ID }, error: null });
    mockRpc.mockRejectedValueOnce({ message: 'Failed to fetch' });
    mockRpc.mockResolvedValue({ data: page(2), error: null });
    await render(<App />);

    expect(await screen.findByTestId('home-error')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText(t('customer.home.retry')));
    });

    expect(await screen.findByText('مطعم 1')).toBeTruthy();
    expect(screen.queryByTestId('home-error')).toBeNull();
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(mockRpc).toHaveBeenLastCalledWith(
      'list_city_restaurants',
      expect.objectContaining({ p_cursor: null }),
    );
  });

  it('shows the empty state when the city has no restaurants yet', async () => {
    withConfig();
    mockMaybeSingle.mockResolvedValue({ data: { id: CITY_ID }, error: null });
    mockRpc.mockResolvedValue({ data: [], error: null });
    await render(<App />);

    expect(await screen.findByTestId('home-empty')).toBeTruthy();
    expect(screen.getByText(t('customer.home.empty.title'))).toBeTruthy();
    await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
  });
});

import { parseLocationRows, type LocationDirectory } from '@kfs/catalog';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { t } from '@kfs/shared';

import { LocationScreen } from './LocationScreen';
import { CITY_ID, locationRow, locationRows, ZONE_ID, ZONE_ID_2 } from '../test/fixtures';

function directoryOf(rows: unknown): LocationDirectory {
  const parsed = parseLocationRows(rows);
  if (!parsed.ok) throw new Error('fixture did not parse');
  return parsed.data;
}

const SINGLE_CITY = directoryOf(locationRows());
const TWO_CITIES = directoryOf([
  ...locationRows(),
  locationRow({
    city_id: 'b2000000-0000-0000-0000-00000000000b',
    city_code: 'desouk',
    city_name_ar: 'دسوق',
    zone_id: 'b2200000-0000-0000-0000-000000000001',
    zone_name_ar: 'وسط دسوق',
  }),
]);
const DIRECTORY = SINGLE_CITY;

function renderScreen(overrides: Partial<Parameters<typeof LocationScreen>[0]> = {}) {
  return render(
    <LocationScreen
      directory={DIRECTORY}
      status="ready"
      error={null}
      onRetry={jest.fn()}
      onSelect={jest.fn(() => true)}
      {...overrides}
    />,
  );
}

describe('LocationScreen', () => {
  it('walks governorate → city → zone', async () => {
    const onSelect = jest.fn(() => true);
    await renderScreen({ onSelect, directory: TWO_CITIES });

    expect(screen.getByText(t('customer.location.title'))).toBeTruthy();
    expect(screen.getByTestId('governorate-kafr-el-sheikh')).toBeTruthy();

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    expect(await screen.findByTestId('city-kafr-el-sheikh')).toBeTruthy();

    fireEvent.press(screen.getByTestId('city-kafr-el-sheikh'));
    expect(await screen.findByTestId('location-zones')).toBeTruthy();

    fireEvent.press(screen.getByTestId('zone-حي الأربعين'));
    expect(onSelect).toHaveBeenCalledWith(CITY_ID, ZONE_ID_2);
  });

  it('shows the fee and the ETA window of each zone', async () => {
    await renderScreen({ directory: TWO_CITIES });
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    fireEvent.press(await screen.findByTestId('city-kafr-el-sheikh'));

    expect(await screen.findByText(/التوصيل 15\.00 ج\.م/)).toBeTruthy();
    expect(screen.getByText(/خلال 15–35 دقيقة/)).toBeTruthy();
  });

  it('marks a free delivery zone instead of printing zero', async () => {
    const free = directoryOf([locationRow({ delivery_fee_piastres: 0 })]);
    await renderScreen({ directory: free });
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));

    expect(await screen.findByText(/توصيل مجاني/)).toBeTruthy();
  });

  it('lists only the zones the server returned, so an inactive zone cannot appear', async () => {
    // The directory never contains a deactivated zone: it is excluded server side.
    await renderScreen({ directory: TWO_CITIES });
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    fireEvent.press(await screen.findByTestId('city-kafr-el-sheikh'));

    expect(await screen.findByText('وسط المدينة')).toBeTruthy();
    expect(screen.getByTestId('location-zones').children).toHaveLength(2);
  });

  it('stays on the zone step when the server rejects the pair', async () => {
    const onSelect = jest.fn(() => false);
    await renderScreen({ onSelect, directory: SINGLE_CITY });
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));

    await screen.findByTestId('location-zones');
    fireEvent.press(screen.getByTestId('zone-وسط المدينة'));

    expect(onSelect).toHaveBeenCalledWith(CITY_ID, ZONE_ID);
    expect(screen.getByTestId('location-zones')).toBeTruthy();
  });

  it('jumps straight to the zones when the governorate has a single city', async () => {
    await renderScreen({ directory: SINGLE_CITY });

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));

    expect(await screen.findByTestId('location-zones')).toBeTruthy();
    expect(screen.queryByTestId('location-cities')).toBeNull();
  });

  it('offers a retry when the directory fails', async () => {
    const onRetry = jest.fn();
    await renderScreen({ directory: null, status: 'error', onRetry, error: null });

    expect(screen.getByTestId('location-error')).toBeTruthy();
    fireEvent.press(screen.getByText(t('customer.home.retry')));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('explains an empty directory instead of showing no buttons at all', async () => {
    await renderScreen({ directory: directoryOf([]) });

    expect(screen.getByTestId('location-empty')).toBeTruthy();
    expect(screen.getByText(t('customer.location.empty.title'))).toBeTruthy();
  });

  it('shows a skeleton message while the directory is loading', async () => {
    await renderScreen({ directory: null, status: 'loading' });

    expect(screen.getByTestId('location-loading')).toBeTruthy();
  });

  it('lets the customer go back from the city step', async () => {
    await renderScreen({ directory: TWO_CITIES });
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));

    expect(await screen.findByTestId('location-cities')).toBeTruthy();

    fireEvent.press(screen.getByText(t('customer.location.back')));

    await waitFor(() => expect(screen.getByTestId('location-governorates')).toBeTruthy());
  });

  it('shows the stale notice and the cancel button when a choice already exists', async () => {
    const onCancel = jest.fn();
    await renderScreen({ notice: t('customer.location.stale'), onCancel });

    expect(screen.getByTestId('location-notice')).toBeTruthy();
    expect(screen.getByText(t('customer.location.stale'))).toBeTruthy();

    fireEvent.press(screen.getByTestId('location-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

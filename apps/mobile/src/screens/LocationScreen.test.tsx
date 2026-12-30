import { findSelection, parseLocationRows, type LocationDirectory } from '@kfs/catalog';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { t } from '@kfs/shared';

import { LocationScreen } from './LocationScreen';
import {
  CITY_ID,
  GOVERNORATE_ID,
  locationRow,
  locationRows,
  ZONE_ID,
  ZONE_ID_2,
} from '../test/fixtures';

// The shared CI runner also runs the web suites; a cold first render of the
// virtualised list can take longer than Jest's five-second default there.
jest.setTimeout(15_000);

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
const NO_ZONES: LocationDirectory = {
  governorates: [
    {
      id: GOVERNORATE_ID,
      code: 'kafr-el-sheikh',
      name_ar: 'كفر الشيخ',
      cities: [
        {
          id: CITY_ID,
          code: 'kafr-el-sheikh',
          name_ar: 'كفر الشيخ',
          timezone: 'Africa/Cairo',
          currency: 'EGP',
          zones: [],
        },
      ],
    },
  ],
};

function renderScreen(overrides: Partial<Parameters<typeof LocationScreen>[0]> = {}) {
  return render(
    <LocationScreen
      directory={SINGLE_CITY}
      status="ready"
      error={null}
      onRetry={jest.fn()}
      onConfirm={jest.fn(() => null)}
      {...overrides}
    />,
  );
}

describe('LocationScreen', () => {
  it('walks governorate → city → zone and confirms the explicit pair', async () => {
    const onConfirm = jest.fn(() => findSelection(TWO_CITIES, CITY_ID, ZONE_ID));
    await renderScreen({ onConfirm, directory: TWO_CITIES });

    expect(screen.getByText(t('customer.location.title'))).toBeTruthy();
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    expect(await screen.findByTestId('city-kafr-el-sheikh')).toBeTruthy();

    fireEvent.press(screen.getByTestId('city-kafr-el-sheikh'));
    expect(await screen.findByTestId('location-zones')).toBeTruthy();

    fireEvent.press(screen.getByTestId(`zone-${ZONE_ID}`));
    await screen.findByText(t('customer.location.selected'));
    fireEvent.press(screen.getByTestId('location-confirm'));

    expect(onConfirm).toHaveBeenCalledWith(CITY_ID, ZONE_ID);
  });

  it('does not confirm just because a zone is suggested', async () => {
    const onConfirm = jest.fn(() => null);
    await renderScreen({ onConfirm });

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');

    expect(screen.getByText(t('customer.location.suggested'))).toBeTruthy();
    expect(screen.getByTestId('location-confirm').props.accessibilityState).toEqual({
      disabled: true,
    });
    fireEvent.press(screen.getByTestId('location-confirm'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('marks the zone the customer tapped as selected', async () => {
    const onConfirm = jest.fn(() => findSelection(SINGLE_CITY, CITY_ID, ZONE_ID));
    await renderScreen({ onConfirm });

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');
    fireEvent.press(screen.getByTestId(`zone-${ZONE_ID}`));

    expect(await screen.findByText(t('customer.location.selected'))).toBeTruthy();
    expect(screen.getByTestId('location-confirm').props.accessibilityState).toEqual({
      disabled: false,
    });

    fireEvent.press(screen.getByTestId('location-confirm'));
    expect(onConfirm).toHaveBeenCalledWith(CITY_ID, ZONE_ID);
  });

  it('stays on the zone step when the directory rejects the pair', async () => {
    const onConfirm = jest.fn(() => null);
    await renderScreen({ onConfirm });

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');
    fireEvent.press(screen.getByTestId(`zone-${ZONE_ID}`));
    await screen.findByText(t('customer.location.selected'));
    fireEvent.press(screen.getByTestId('location-confirm'));

    expect(onConfirm).toHaveBeenCalledWith(CITY_ID, ZONE_ID);
    expect(await screen.findByTestId('location-selection-error')).toBeTruthy();
    expect(screen.getByTestId('location-zones')).toBeTruthy();
  });

  it('shows the fee, the ETA window and the zone minimum', async () => {
    await renderScreen({ directory: TWO_CITIES });
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    fireEvent.press(await screen.findByTestId('city-kafr-el-sheikh'));

    expect(await screen.findByText(/التوصيل 15\.00 ج\.م/)).toBeTruthy();
    expect(screen.getByText(/خلال 15–35 دقيقة/)).toBeTruthy();
    expect(screen.getAllByText(/أقل طلب 50\.00 ج\.م/)).toHaveLength(2);
  });

  it('marks a free delivery zone instead of printing zero', async () => {
    const free = directoryOf([locationRow({ delivery_fee_piastres: 0 })]);
    await renderScreen({ directory: free });
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));

    expect(await screen.findByText(/توصيل مجاني/)).toBeTruthy();
  });

  it('jumps straight to the zones when the governorate has a single city', async () => {
    await renderScreen();

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));

    expect(await screen.findByTestId('location-zones')).toBeTruthy();
    expect(screen.queryByTestId('location-cities')).toBeNull();
  });

  it('lets the customer go back from the city step', async () => {
    await renderScreen({ directory: TWO_CITIES });
    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));

    expect(await screen.findByTestId('location-cities')).toBeTruthy();
    fireEvent.press(screen.getByTestId('location-back'));

    await waitFor(() => expect(screen.getByTestId('location-governorates')).toBeTruthy());
  });

  it('shows the current selection and preselects its zone when editing', async () => {
    const initial = findSelection(SINGLE_CITY, CITY_ID, ZONE_ID_2);
    if (initial === null) throw new Error('fixture selection missing');
    await renderScreen({ initialSelection: initial, onCancel: jest.fn() });

    expect(screen.getByTestId('location-current')).toBeTruthy();
    expect(screen.getByText(/كفر الشيخ · كفر الشيخ · حي الأربعين/)).toBeTruthy();

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    await screen.findByTestId('location-zones');

    expect(screen.getByTestId(`zone-${ZONE_ID_2}`).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByTestId('location-confirm').props.accessibilityState).toEqual({
      disabled: false,
    });
  });

  it('offers cancel only when a confirmed choice exists', async () => {
    const onCancel = jest.fn();
    const initial = findSelection(SINGLE_CITY, CITY_ID, ZONE_ID);
    if (initial === null) throw new Error('fixture selection missing');
    await renderScreen({ initialSelection: initial, onCancel });

    fireEvent.press(screen.getByTestId('location-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('offers a retry when the directory fails', async () => {
    const onRetry = jest.fn();
    await renderScreen({ directory: null, status: 'error', onRetry, error: null });

    expect(screen.getByTestId('location-error')).toBeTruthy();
    fireEvent.press(screen.getByText(t('customer.home.retry')));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('explains an empty directory instead of showing no buttons', async () => {
    await renderScreen({ directory: directoryOf([]) });

    expect(screen.getByTestId('location-empty')).toBeTruthy();
    expect(screen.getByText(t('customer.location.empty.title'))).toBeTruthy();
  });

  it('shows a loading message while the directory is in flight', async () => {
    await renderScreen({ directory: null, status: 'loading' });

    expect(screen.getByTestId('location-loading')).toBeTruthy();
  });

  it('explains a city with no delivery zones', async () => {
    await renderScreen({ directory: NO_ZONES });

    fireEvent.press(screen.getByTestId('governorate-kafr-el-sheikh'));
    expect(await screen.findByTestId('location-empty-zones')).toBeTruthy();
    expect(screen.getByTestId('location-confirm').props.accessibilityState).toEqual({
      disabled: true,
    });
  });
});

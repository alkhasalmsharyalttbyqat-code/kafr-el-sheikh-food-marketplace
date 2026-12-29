import { parseLocationRows, type LocationDirectory } from '@kfs/catalog';

import {
  CITY_ID,
  GOVERNORATE_ID,
  ZONE_ID,
  ZONE_ID_2,
  locationRow,
  locationRows,
} from '../test/fixtures';
import { createLocationStore, EMPTY_LOCATION_STATE } from './locationStore';

const GOV_B = '90000000-0000-0000-0000-000000000002';
const CITY_B = 'b2000000-0000-0000-0000-00000000000b';
const ZONE_B1 = 'b2200000-0000-0000-0000-000000000001';

function directoryOf(rows: Record<string, unknown>[] = locationRows()): LocationDirectory {
  const parsed = parseLocationRows(rows);
  if (!parsed.ok) throw new Error(`unexpected parse failure: ${parsed.code}`);
  return parsed.data;
}

function twoGovernorates(): LocationDirectory {
  return directoryOf([
    ...locationRows(),
    locationRow({
      governorate_id: GOV_B,
      governorate_code: 'gharbia',
      governorate_name_ar: 'الغربية',
      city_id: CITY_B,
      city_code: 'tanta',
      city_name_ar: 'طنطا',
      zone_id: ZONE_B1,
      zone_name_ar: 'سيدي عبد الله',
    }),
  ]);
}

describe('createLocationStore', () => {
  it('starts empty and cannot resolve a choice before a directory arrives', () => {
    const store = createLocationStore();

    expect(store.getState()).toEqual(EMPTY_LOCATION_STATE);
    expect(store.select(CITY_ID, ZONE_ID)).toBeNull();
    expect(store.getState().selection).toBeNull();
  });

  it('resolves a valid city/zone pair with names from the directory', () => {
    const store = createLocationStore();
    store.setDirectory(directoryOf());

    const selection = store.select(CITY_ID, ZONE_ID_2);

    expect(selection).toEqual({
      governorateId: GOVERNORATE_ID,
      governorateNameAr: 'كفر الشيخ',
      cityId: CITY_ID,
      cityNameAr: 'كفر الشيخ',
      zoneId: ZONE_ID_2,
      zoneNameAr: 'حي الأربعين',
    });
    expect(store.getState().selection).toBe(selection);
  });

  it('refuses a zone from another city or an unknown pair and keeps the current choice', () => {
    const store = createLocationStore();
    store.setDirectory(twoGovernorates());
    const first = store.select(CITY_ID, ZONE_ID);

    expect(store.select(CITY_ID, ZONE_B1)).toBeNull();
    expect(store.select('b1000000-0000-0000-0000-0000000000ff', ZONE_ID)).toBeNull();
    expect(store.getState().selection).toBe(first);
  });

  it('re-resolves the choice against an updated directory and refreshes names', () => {
    const store = createLocationStore();
    store.setDirectory(directoryOf());
    store.select(CITY_ID, ZONE_ID);

    store.setDirectory(directoryOf([locationRow({ zone_name_ar: 'وسط البلد' })]));

    expect(store.getState().selection?.zoneNameAr).toBe('وسط البلد');
  });

  it('drops a choice whose zone disappeared from the new directory', () => {
    const store = createLocationStore();
    store.setDirectory(directoryOf());
    store.select(CITY_ID, ZONE_ID_2);

    store.setDirectory(directoryOf([locationRow()]));

    expect(store.getState().directory).not.toBeNull();
    expect(store.getState().selection).toBeNull();
  });

  it('drops a choice whose zone moved to another city', () => {
    const store = createLocationStore();
    store.setDirectory(directoryOf());
    store.select(CITY_ID, ZONE_ID_2);

    store.setDirectory(
      directoryOf([
        locationRow(),
        locationRow({
          city_id: CITY_B,
          city_code: 'tanta',
          city_name_ar: 'طنطا',
          zone_id: ZONE_ID_2,
        }),
      ]),
    );

    expect(store.getState().selection).toBeNull();
  });

  it('keeps the same selection object when a refreshed directory still serves it', () => {
    const store = createLocationStore();
    store.setDirectory(directoryOf());
    const selection = store.select(CITY_ID, ZONE_ID);

    store.setDirectory(directoryOf());

    expect(store.getState().selection).toBe(selection);
  });

  it('notifies subscribers only when the state really changes', () => {
    const store = createLocationStore();
    const listener = jest.fn();
    store.subscribe(listener);
    const directory = directoryOf();

    store.setDirectory(directory);
    store.setDirectory(directory);
    store.select(CITY_ID, ZONE_ID);
    store.select(CITY_ID, ZONE_ID);

    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('stops notifying a listener after it unsubscribes', () => {
    const store = createLocationStore();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);

    store.setDirectory(directoryOf());
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.select(CITY_ID, ZONE_ID);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('switches governorate to its first served zone', () => {
    const store = createLocationStore();
    store.setDirectory(twoGovernorates());
    store.select(CITY_ID, ZONE_ID);

    const moved = store.selectGovernorate(GOV_B);

    expect(moved).toMatchObject({
      governorateId: GOV_B,
      governorateNameAr: 'الغربية',
      cityId: CITY_B,
      zoneId: ZONE_B1,
    });
    expect(store.getState().selection).toBe(moved);
  });

  it('keeps the current choice when the governorate does not change', () => {
    const store = createLocationStore();
    store.setDirectory(twoGovernorates());
    const selection = store.select(CITY_ID, ZONE_ID_2);
    const listener = jest.fn();
    store.subscribe(listener);

    expect(store.selectGovernorate(GOVERNORATE_ID)).toBe(selection);
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps the zone when switching to a city that still serves it', () => {
    const store = createLocationStore();
    store.setDirectory(directoryOf());
    store.select(CITY_ID, ZONE_ID_2);

    expect(store.selectCity(CITY_ID)?.zoneId).toBe(ZONE_ID_2);
  });

  it('falls back to the first zone of a city that does not serve the current zone', () => {
    const store = createLocationStore();
    store.setDirectory(twoGovernorates());
    store.select(CITY_ID, ZONE_ID_2);

    const moved = store.selectCity(CITY_B);

    expect(moved).toMatchObject({ cityId: CITY_B, zoneId: ZONE_B1 });
  });

  it('follows a zone to whichever city serves it', () => {
    const store = createLocationStore();
    store.setDirectory(twoGovernorates());
    store.select(CITY_ID, ZONE_ID);

    const moved = store.selectZone(ZONE_B1);

    expect(moved).toMatchObject({
      governorateId: GOV_B,
      cityId: CITY_B,
      zoneId: ZONE_B1,
    });
  });

  it('refuses to switch to an unknown city, governorate or zone', () => {
    const store = createLocationStore();
    store.setDirectory(twoGovernorates());
    const selection = store.select(CITY_ID, ZONE_ID);

    expect(store.selectCity('b1000000-0000-0000-0000-0000000000ff')).toBeNull();
    expect(store.selectGovernorate('90000000-0000-0000-0000-0000000000ff')).toBeNull();
    expect(store.selectZone('b1100000-0000-0000-0000-0000000000ff')).toBeNull();
    expect(store.getState().selection).toBe(selection);
  });

  it('clear drops the choice but keeps the directory usable', () => {
    const store = createLocationStore();
    store.setDirectory(directoryOf());
    store.select(CITY_ID, ZONE_ID);

    store.clear();

    expect(store.getState().selection).toBeNull();
    expect(store.getState().directory).not.toBeNull();
    expect(store.select(CITY_ID, ZONE_ID)).not.toBeNull();
  });

  it('does not notify when clearing an empty choice', () => {
    const store = createLocationStore();
    store.setDirectory(directoryOf());
    const listener = jest.fn();
    store.subscribe(listener);

    store.clear();

    expect(listener).not.toHaveBeenCalled();
  });
});

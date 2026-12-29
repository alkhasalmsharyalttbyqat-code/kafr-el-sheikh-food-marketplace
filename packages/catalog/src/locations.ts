import { z } from 'zod';
import { catalogFailure, catalogSuccess, type CatalogResult } from './errors';

/**
 * The customer's choice of where to order from. The server returns one row per
 * active zone; the phone groups them, because that is one request instead of
 * three and a weak connection should not pay for a tree walk.
 */
export interface LocationZone {
  readonly id: string;
  readonly name_ar: string;
  readonly delivery_fee_piastres: number;
  readonly min_order_piastres: number;
  readonly eta_min_minutes: number;
  readonly eta_max_minutes: number;
}

export interface LocationCity {
  readonly id: string;
  readonly code: string;
  readonly name_ar: string;
  readonly timezone: string;
  readonly currency: string;
  readonly zones: readonly LocationZone[];
}

export interface LocationGovernorate {
  readonly id: string;
  readonly code: string;
  readonly name_ar: string;
  readonly cities: readonly LocationCity[];
}

export interface LocationDirectory {
  readonly governorates: readonly LocationGovernorate[];
}

/** A resolved choice: names are cached with it so the header renders offline. */
export interface LocationSelection {
  readonly governorateId: string;
  readonly governorateNameAr: string;
  readonly cityId: string;
  readonly cityNameAr: string;
  readonly zoneId: string;
  readonly zoneNameAr: string;
}

const count = z.union([z.number(), z.string()]).transform((value) => Number(value));

const rowSchema = z.object({
  governorate_id: z.guid(),
  governorate_code: z.string().min(2),
  governorate_name_ar: z.string().min(2),
  city_id: z.guid(),
  city_code: z.string().min(2),
  city_name_ar: z.string().min(2),
  city_timezone: z.string().min(1),
  city_currency: z.string().min(1),
  zone_id: z.guid(),
  zone_name_ar: z.string().min(2),
  delivery_fee_piastres: count,
  min_order_piastres: count,
  eta_min_minutes: count,
  eta_max_minutes: count,
});

export function parseLocationRows(data: unknown): CatalogResult<LocationDirectory> {
  const rows = z.array(rowSchema).safeParse(data);
  if (!rows.success) return catalogFailure('unexpected');

  const governorates: LocationGovernorate[] = [];
  const citiesByGovernorate = new Map<string, LocationCity[]>();
  const zonesByCity = new Map<string, LocationZone[]>();

  for (const row of rows.data) {
    let cities = citiesByGovernorate.get(row.governorate_id);
    if (cities === undefined) {
      cities = [];
      citiesByGovernorate.set(row.governorate_id, cities);
      governorates.push({
        id: row.governorate_id,
        code: row.governorate_code,
        name_ar: row.governorate_name_ar,
        cities,
      });
    }

    let city = cities.find((candidate) => candidate.id === row.city_id);
    if (city === undefined) {
      const zones = zonesByCity.get(row.city_id) ?? [];
      zonesByCity.set(row.city_id, zones);
      city = {
        id: row.city_id,
        code: row.city_code,
        name_ar: row.city_name_ar,
        timezone: row.city_timezone,
        currency: row.city_currency,
        zones,
      };
      cities.push(city);
    }

    const zones = zonesByCity.get(row.city_id) as LocationZone[];
    if (zones.some((zone) => zone.id === row.zone_id)) continue;
    zones.push({
      id: row.zone_id,
      name_ar: row.zone_name_ar,
      delivery_fee_piastres: row.delivery_fee_piastres,
      min_order_piastres: row.min_order_piastres,
      eta_min_minutes: row.eta_min_minutes,
      eta_max_minutes: row.eta_max_minutes,
    });
  }

  return catalogSuccess({ governorates });
}

/** The city the build-time code points at, used only to pre-select the picker. */
export function findCityByCode(
  directory: LocationDirectory,
  code: string,
): { readonly governorate: LocationGovernorate; readonly city: LocationCity } | null {
  for (const governorate of directory.governorates) {
    const city = governorate.cities.find((candidate) => candidate.code === code);
    if (city !== undefined) return { governorate, city };
  }
  return null;
}

/**
 * Turns a stored or tapped pair of ids into a full selection. Returns null when
 * the zone is not one of that city's zones, which is how a saved zone that was
 * deactivated (or moved to another city) is caught before any request is sent.
 */
export function findSelection(
  directory: LocationDirectory,
  cityId: string,
  zoneId: string,
): LocationSelection | null {
  for (const governorate of directory.governorates) {
    const city = governorate.cities.find((candidate) => candidate.id === cityId);
    if (city === undefined) continue;

    const zone = city.zones.find((candidate) => candidate.id === zoneId);
    if (zone === undefined) return null;

    return {
      governorateId: governorate.id,
      governorateNameAr: governorate.name_ar,
      cityId: city.id,
      cityNameAr: city.name_ar,
      zoneId: zone.id,
      zoneNameAr: zone.name_ar,
    };
  }
  return null;
}

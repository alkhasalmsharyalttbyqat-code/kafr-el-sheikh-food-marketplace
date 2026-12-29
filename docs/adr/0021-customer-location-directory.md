# 0021 · The customer's location is a server-owned directory, not build-time config

- Status: Accepted
- Date: 2026-12-20
- Builds on: [ADR-0007](./0007-city-id-from-day-one.md)

## Context

Until P8.1A the customer app resolved exactly one city from
`EXPO_PUBLIC_CITY_CODE` at build time and sent that `city_id` to
`list_city_restaurants`. Two things made that insufficient.

First, the product needs a level above the city. Kafr El-Sheikh is a governorate
and a city with the same name; expansion means "a new governorate, then its
cities, then each city's delivery zones". With no governorate row, every future
city would have to be invented in the app.

Second, the customer has to choose a zone, not just a city. Delivery fee, minimum
order and ETA are properties of a zone, and `list_city_restaurants` already
refuses a zone that is inactive or belongs to another city. The app had no way to
obtain a list of zones, so the choice could not exist.

A build-time city code also has a deployment cost: shipping a second city means
shipping a second build.

## Decision

The geography is data, and the phone reads it through one public RPC.

1. **A governorate table above `cities`.** `public.governorates(id, code,
   name_ar, is_active)`; `cities.governorate_id` is nullable and `on delete
   restrict`. A city without a governorate is unpublished: it is never offered to
   a customer and never guessed into one.
2. **One read path: `public.list_public_locations()`.** A `stable`,
   `SECURITY DEFINER` function returning one row per active zone of an active
   city of an active governorate, with the names and the zone pricing attached.
   `anon` holds `EXECUTE`; neither `anon` nor `authenticated` holds any write on
   `governorates`, and customers do not read the table directly.
3. **The phone groups, the server filters.** The directory is small and flat, so
   one request covers governorate → city → zone. A city with no active zone
   returns no rows: it cannot serve anyone, so it is not a choice.
4. **The server stays the authority.** `list_city_restaurants` re-checks that the
   zone is active and belongs to the city on every request. The app validates the
   stored zone against the directory to avoid an obviously dead request, but a
   stale or forged `zone_id` is refused in SQL.
5. **The choice is remembered, and the feed does not wait for it to be
   re-proven.** The selection (ids plus names) is stored with `expo-secure-store`
   under `kfs.customer.location.v1`, restored before any network call, and
   corrected when the directory arrives: a zone that disappeared sends the
   customer back to the picker with an explicit message. If the directory request
   fails, a returning customer still gets the feed with the cached header.
6. **`EXPO_PUBLIC_CITY_CODE` survives as a hint, not as the source of truth.** It
   orders the launch city first in the picker; it no longer resolves `city_id`.

## Alternatives considered

| Alternative | Why rejected |
|---|---|
| Three RPCs (governorates, cities, zones) loaded per step | Three round trips on a 3G connection for data that fits one response, and three loading states to get wrong |
| Read the tables directly with anon `SELECT` | The directory would become a public schema surface; an RPC keeps the shape (and the "no active zone, no row" rule) in one place (ADR-0013) |
| Keep a hard-coded list of zones in the app | Zones carry money (delivery fee, minimum order) and change with operations; shipping a build per zone change is not viable, and it duplicates a pricing source of truth (ADR-0014) |
| Ask for GPS and match a zone polygon | No polygons exist, `coverage_zones` has no geometry, and location permission is a bigger product decision than P8.1A; the zone list is honest and works offline |
| Trust the stored zone and keep the request | A deactivated zone would surface as a generic feed error; the directory lets the app say which zone is gone and offer the picker |
| Blocked the feed until the directory answers | Loses offline-first launch: a customer with a saved zone would stare at a spinner when the directory endpoint is slow but the feed is cached in flight |

## Consequences

- Positive: adding a governorate or a city is a data migration plus its zones;
  the app needs no rebuild. The picker cannot offer a zone the order path would
  reject, because both read the same rows.
- Positive: one new pgTAP file (`222_customer_locations`) pins the visibility
  rules: inactive governorate, city or zone removes the row, a zone is never
  paired with another city, and `list_city_restaurants` still refuses a foreign or
  deactivated zone.
- Negative / cost: the directory is a full read on every launch. It is bounded by
  the number of zones the business operates; when that stops being small, the RPC
  needs a city filter and the picker needs a search step.
- Negative / cost: a saved zone that was revoked costs one refused request before
  the app recovers, because the feed starts in parallel with the directory.
- Follow-up work: an admin surface for governorates and cities (today they are
  seeded and edited by migration), zone geometry if maps arrive, and a
  `cities.governorate_id NOT NULL` step once every published city has a parent.
- `apps/mobile/src/services/city.ts` and `useCityId` were deleted: the lookup they
  performed is now part of the directory. `apps/mobile/src/screens/LocationScreen.tsx`
  and `useCustomerLocation` replace them.

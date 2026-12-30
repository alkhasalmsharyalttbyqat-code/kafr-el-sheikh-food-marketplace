# 0021 · The customer location directory is server-owned, explicit, and in memory

- Status: Accepted
- Date: 2026-12-30
- Builds on: [ADR-0007](./0007-city-id-from-day-one.md)
- Related: [ADR-0013](./0013-rls-as-authorization-boundary.md),
  [ADR-0014](./0014-server-side-order-pricing.md),
  [ADR-0019](./0019-admin-reads-need-aal2.md),
  [ADR-0020](./0020-administrative-writes-need-rpcs.md)

## Context

Until P8.1 the customer app resolved exactly one city from
`EXPO_PUBLIC_CITY_CODE` at build time and sent that `city_id` to
`list_city_restaurants`. That could not express the product's geography:

- the business needs a governorate level above the city, so expansion is data
  entry rather than an app rebuild;
- delivery fee, minimum order and ETA belong to a **coverage zone**, not to the
  city, so the customer must choose a zone;
- a zone that is inactive or belongs to another city must be rejected before an
  order is attempted.

The app also has to stay usable on a weak connection and on a low-end phone. The
directory is therefore fetched once, grouped on the phone, and cached in memory
for the running session.

Two earlier assumptions do not match `main` and are corrected here:

- `coverage_zones` **does** have a geometry column. It is
  `boundary extensions.geography (polygon, 4326)`, nullable. It is not used by the
  public directory or the feed; see the data model below.
- the location choice is **not** persisted. `locationStore` is an in-memory store.
  It is not written to `expo-secure-store`, is not restored at launch, and is not
  synchronised between devices.

## Decision

1. **Geography is data.** `governorates` sits above `cities`; `cities.governorate_id`
   is nullable and `on delete restrict`. A city without a governorate is simply
   not published to customers. `coverage_zones` belongs to a city and carries the
   zone's default fee, minimum, ETA range and optional boundary.
2. **One public directory read.** `public.list_public_locations()` returns one flat
   row per active zone of an active city of an active governorate. The phone groups
   those rows into governorate → city → zone. There is no per-level round trip and
   no direct geography-table query in the customer app.
3. **The restaurant list stays server-authoritative.**
   `public.list_city_restaurants(p_city, p_zone, p_limit, p_cursor)` re-checks that
   the city is active and that the zone is active and belongs to that city. With a
   zone, it returns only restaurants that have a `restaurant_delivery_zones` row for
   that zone. A forged or stale zone returns `ZONE_INVALID` (`22023`).
4. **The client keeps a small, explicit state layer.** `CatalogService.locations()`
   parses the RPC payload into `LocationDirectory`; `findSelection` turns a city/zone
   pair into a `LocationSelection` or `null`; `locationStore` holds the directory and
   the confirmed choice. The store is shared in memory for the session; tests inject
   their own store.
5. **The customer confirms before the feed appears.** The picker browses in local
   state. The first zone is a suggestion, not a choice. Only `onConfirm` →
   `store.select` writes a confirmed selection, and only then does `App` render the
   home feed for that city and zone.
6. **Restaurant pricing comes from the restaurant's zone row.** The directory's
   `coverage_zones.delivery_fee_piastres` / `min_order_piastres` are zone metadata
   shown in the picker. The card and the order use the values joined from
   `restaurant_delivery_zones` for that restaurant and zone. A missing restaurant
   zone row is "not served", never a free delivery.

## Data model

The P8.1A migration is `supabase/migrations/20261229120000_customer_locations.sql`;
the base geography is `20261220120100_geography.sql`, and the restaurant/zone link is
`20261220120300_catalog.sql`.

### `public.governorates`

- `id uuid primary key default gen_random_uuid()`
- `code text not null unique check (code ~ '^[a-z0-9-]{2,32}$')`
- `name_ar text not null check (length(btrim(name_ar)) between 2 and 120)`
- `is_active boolean not null default true`
- `created_at`, `updated_at timestamptz not null default now()`
- `updated_at` and audit triggers are attached; RLS is enabled.

### `public.cities`

- `id uuid primary key default gen_random_uuid()`
- `code text not null unique check (code ~ '^[a-z0-9-]{2,32}$')`
- `name_ar text not null check (length(btrim(name_ar)) between 2 and 120)`
- `is_active boolean not null default true`
- `timezone text not null default 'Africa/Cairo'`
- `currency text not null default 'EGP' check (currency ~ '^[A-Z]{3}$')`
- `governorate_id uuid references public.governorates (id) on delete restrict`
- `created_at`, `updated_at timestamptz not null default now()`
- partial index `cities_governorate_idx on cities (governorate_id) where is_active`.
- A city created outside the launch seed has `governorate_id = null` until an
  operator assigns it; `list_public_locations` never guesses a parent.

### `public.coverage_zones`

- `id uuid primary key default gen_random_uuid()`
- `city_id uuid not null references public.cities (id) on delete restrict`
- `name_ar text not null check (length(btrim(name_ar)) between 2 and 120)`
- `is_active boolean not null default true`
- `delivery_fee_piastres bigint not null default 0 check (delivery_fee_piastres >= 0)`
- `min_order_piastres bigint not null default 0 check (min_order_piastres >= 0)`
- `eta_min_minutes smallint not null default 15 check (eta_min_minutes >= 0)`
- `eta_max_minutes smallint not null default 60 check (eta_max_minutes >= 0)`
- `boundary extensions.geography (polygon, 4326)` — nullable, no default, and **no
  spatial index**.
- `created_at`, `updated_at timestamptz not null default now()`
- `coverage_zones_eta_order check (eta_max_minutes >= eta_min_minutes)`
- `coverage_zones_city_name_unique unique (city_id, name_ar)`
- partial index `coverage_zones_city_active_idx on coverage_zones (city_id) where is_active`.

`boundary` is storage for an administrative boundary, not a routing input. The
public directory does not select it and the feed does not test a point against it.
`admin_save_zone(p_boundary_geojson jsonb)` accepts `Polygon` or `MultiPolygon`
GeoJSON and writes
`ST_SetSRID(ST_GeomFromGeoJSON(...), 4326)::extensions.geography`; the column's
type modifier is still `polygon`, so the `MultiPolygon` branch is not exercised by
the customer flow and should be verified before a map feature relies on it.

### `public.restaurant_delivery_zones`

- `restaurant_id uuid not null references public.restaurants (id) on delete cascade`
- `zone_id uuid not null references public.coverage_zones (id) on delete restrict`
- `delivery_fee_piastres bigint not null default 0 check (delivery_fee_piastres >= 0)`
- `min_order_piastres bigint not null default 0 check (min_order_piastres >= 0)`
- `eta_minutes smallint not null default 45 check (eta_minutes between 1 and 240)`
- `created_at`, `updated_at timestamptz not null default now()`
- `primary key (restaurant_id, zone_id)`
- index `restaurant_delivery_zones_zone_idx on restaurant_delivery_zones (zone_id)`.

This table is the eligibility and per-restaurant pricing record. A restaurant can
serve many zones; a zone can have many restaurants. The city guards
`restaurant_delivery_zones_city` and `restaurant_delivery_zones_city_guard` reject a
row whose zone and restaurant belong to different cities. `place_order` repeats the
check and also requires the zone to be active.

## Read path and RLS

| Object | Client access | Policy / filter |
|---|---|---|
| `public.list_public_locations()` | `EXECUTE` to `anon`, `authenticated` | `SECURITY DEFINER`, `stable`, `search_path = ''`; joins active `coverage_zones` → active `cities` → active `governorates` |
| `public.list_city_restaurants(...)` | `EXECUTE` to `anon`, `authenticated` | `SECURITY DEFINER`, `stable`, `search_path = ''`; rejects an unknown/inactive city or a zone that is inactive or from another city |
| `governorates` | `SELECT` to `authenticated` only; no `anon` grant; RLS enabled | `is_active or app.is_super_admin()`; no client write grant |
| `cities` | `SELECT` to `anon`, `authenticated` | `is_active or app.is_city_admin_mfa(id)`; no client write grant |
| `coverage_zones` | `SELECT` to `anon`, `authenticated` | `is_active or app.is_city_admin_mfa(city_id)`; `INSERT`/`UPDATE`/`DELETE` revoked from clients; administrative writes go through `admin_save_zone` / `admin_set_zone_active` |
| `restaurant_delivery_zones` | `SELECT` to `anon`, `authenticated` | public restaurant, staff, or city admin with `aal2`; merchant writes stay with the restaurant manager |

The customer app uses the two RPCs, not these table grants. The RPCs run as the
owner and apply their own active/status filters; returns contain only public fields.
`anon` cannot read `governorates` directly (`supabase/tests/222_customer_locations`
asserts `42501`), while `cities` and `coverage_zones` keep the anonymous catalog
read path used elsewhere.

One current inconsistency: the `governorates` policy uses `app.is_super_admin()`,
not `app.is_super_admin_mfa()`. Active rows are public to `authenticated`; the only
effect is that an `aal1` super administrator can read inactive governorates directly.
The customer directory is unaffected because the RPC filters `is_active`, but this
branch should be aligned with ADR-0019 before governorate administration exists.

## Public RPC contracts

### `list_public_locations()`

Returns one row per active zone with:

`governorate_id`, `governorate_code`, `governorate_name_ar`, `city_id`, `city_code`,
`city_name_ar`, `city_timezone`, `city_currency`, `zone_id`, `zone_name_ar`,
`delivery_fee_piastres`, `min_order_piastres`, `eta_min_minutes`,
`eta_max_minutes`.

It does **not** return `boundary`, timestamps, inactive rows, or any restaurant or
user data. Ordering is `(governorate_name_ar, city_name_ar, zone_name_ar, zone_id)`.
A city with no active zone produces no rows, so it cannot appear as a choice.

### `list_city_restaurants(p_city uuid, p_zone uuid default null, p_limit integer default 20, p_cursor text default null)`

Returns:

`id`, `slug`, `name_ar`, `description_ar`, `logo_url`, `cover_url`,
`min_order_piastres`, `avg_prep_minutes`, `rating_avg`, `rating_count`,
`is_accepting_orders`, `is_open_now`, `has_schedule`, `delivery_fee_piastres`,
`zone_min_order_piastres`, `eta_minutes`, `next_cursor`.

It returns no phone, address, owner or private restaurant data. It clamps
`p_limit` to `1..50`, requires `p_city`, returns an empty set for an inactive or
unknown city, and raises `ZONE_INVALID` for a zone that is not active or not in
`p_city`. The cursor is the hex-encoded `(name_ar, id)` keyset; `next_cursor` is set
only on the last row of a page that has another page. With `p_zone`, the `left join`
on `restaurant_delivery_zones` plus `dz.zone_id is not null` is the delivery
eligibility filter.

## Client sequence

1. `App` creates one `locationStore` and passes it to `useCustomerLocation`.
2. `useLocations` calls `CatalogService.locations()` →
   `CatalogGateway.listPublicLocations()` → `list_public_locations()`. It exposes
   `loading | ready | error`, the last directory, `isEmpty` and `retry`.
   `parseLocationRows` validates the flat rows and groups them into a
   `LocationDirectory` (`LocationGovernorate` → `LocationCity` → `LocationZone`),
   ignoring duplicate zone ids.
3. On a `ready` directory, `useCustomerLocation` calls `store.setDirectory()`;
   `setDirectory` re-resolves the previous choice with `findSelection` and drops it
   when its city or zone is gone.
4. `LocationScreen` keeps `step`, `governorateId`, `cityId` and `explicitZoneId`
   locally. A governorate with one city opens that city directly; otherwise the
   city step is shown. The city step opens the zone step.
5. With no explicit zone, the first zone is marked **suggested** only. The confirm
   button is disabled until the customer taps a zone; `resolved` is
   `findSelection(directory, city.id, explicitZoneId)`.
6. `onConfirm` calls `useCustomerLocation.select(cityId, zoneId)` →
   `store.select` → `findSelection`. `null` leaves the picker open with
   `customer.location.invalidSelection`; a valid result is stored and `App` closes
   the picker.
7. `App` renders `HomeScreen` with the confirmed `cityId`, `zoneId`, `zoneName` and
   `cityName`. `HomeScreen` uses a `city|zone` key so a location change remounts the
   feed instead of leaving the previous zone's rows on screen.

The build-time city code (`EXPO_PUBLIC_CITY_CODE`) is only a hint: `LocationScreen`
sorts that city first in its governorate. It is not used to resolve `city_id`.

## Validating with `findSelection`

`findSelection(directory, cityId, zoneId)` is the single validator for a
city/zone pair:

- it walks the parsed directory, finds the city, then finds the zone inside that
  city;
- it returns a `LocationSelection` carrying the ids and Arabic names of the
  governorate, city and zone;
- it returns `null` when the city is missing or the zone is not one of that city's
  zones.

The UI never assembles a `LocationSelection` from raw ids. `store.setDirectory`,
`store.select`, `store.selectGovernorate`, `store.selectCity` and `store.selectZone`
all use `findSelection` (or the same directory scan) before committing. The database
does not trust the app's result: `list_city_restaurants` and `place_order` validate
the zone again server-side.

The one-level helpers have explicit semantics: `selectGovernorate` keeps the current
zone when it still belongs to that governorate, otherwise it picks the first zone of
the governorate's first served city; `selectCity` keeps the current zone when that
city serves it, otherwise it picks the city's first zone; `selectZone` finds the city
that serves the zone. `LocationScreen` currently browses in local state and calls
only `select` on confirm; the helpers are for callers that change one level directly.

## Connecting the zone to the feed

`HomeScreen` → `useHomeFeed(service, cityId, zoneId)` →
`CatalogService.cityPage({ cityId, zoneId, limit, cursor })` →
`list_city_restaurants(p_city, p_zone, p_limit, p_cursor)`.

The SQL path is:

- `r.city_id = p_city`, `r.status = 'active'`, `r.deleted_at is null`;
- when `p_zone` is set, `dz.zone_id is not null`, so a restaurant without a
  `restaurant_delivery_zones` row for that zone is absent;
- `dz.delivery_fee_piastres`, `dz.min_order_piastres` (aliased
  `zone_min_order_piastres`) and `dz.eta_minutes` are the per-restaurant values on
  the card;
- `is_open_now` is computed by `app.restaurant_open_at(r.id, now())`, against the
  city time zone, so the phone clock is not the authority.

## Zone data versus restaurant data

The two fee/minimum sources are deliberately different:

| Source | What it means | Where it is shown / used |
|---|---|---|
| `coverage_zones.delivery_fee_piastres`, `min_order_piastres`, `eta_min_*`/`eta_max_*` | the zone's published defaults and ETA range | the location picker (`LocationZone`) |
| `restaurant_delivery_zones.delivery_fee_piastres`, `min_order_piastres`, `eta_minutes` | what this restaurant actually charges and promises in this zone | the home card and the order path |

The card's minimum is `max(restaurant.min_order_piastres, zone_min_order_piastres)`,
where `zone_min_order_piastres` comes from `restaurant_delivery_zones`. The order
path uses `greatest(v_rdz.min_order_piastres, v_rest.min_order_piastres)` and
`v_rdz.delivery_fee_piastres`; it does not price from `coverage_zones`. The picker's
zone fee/minimum are informative zone metadata, not an order quote.

`delivery_fee_piastres = null` on a card means no restaurant zone row was joined.
With a confirmed zone that means the restaurant does not serve it; the card shows
`customer.restaurant.unserved` and hides the fee. It is never rendered as zero.
`0` is a real free-delivery value and is rendered as such.

## Loading, failure, and empty states

- `useLocations` starts in `loading`, keeps the previous directory during a retry,
  and moves to `error` with the last directory intact if the request fails.
  `isEmpty` is true only for a `ready` directory with no governorates.
- `LocationScreen` shows a spinner while loading with no directory, a retry state
  for an error, an empty state for an empty directory, and a no-zones state for a
  city whose zone list is empty.
- `useCustomerLocation` keeps the last valid selection when a refresh fails, so the
  header still has names to render. `App` shows `customer.location.refreshFailed`
  when the picker is open, a confirmed choice exists, and the refresh failed.
- `HomeScreen` shows a skeleton for the first page, a retry state for a first-page
  failure, an empty state with a "change zone" action when there are no restaurants,
  and a footer error for a later page without discarding the rows already on screen.

## Stale responses and remounts

- `useLocations` increments a generation on every attempt and on unmount; an older
  directory response cannot overwrite a newer one.
- `useHomeFeed` does the same for the first page and checks the generation before
  appending a later page, so a slow previous-zone response is ignored.
- `HomeScreen` uses `cityId|zoneId` as a component key. Changing the confirmed
  location remounts the feed, which is how the old zone's rows disappear
  immediately; a refresh of the same location keeps the rows while it runs.
- `useCustomerLocation.syncDirectory` pushes the latest directory into the store
  before resolving a tap, covering the render where the directory arrived but the
  store effect has not run yet.

## Changing the location

`App` owns `pickerOpen` and `confirmed`. "Change zone" in the home header sets
`pickerOpen = true`; the picker receives the confirmed selection as
`initialSelection`, displays it as the current location, and preselects its zone
when its city is reopened. The picker's cancel/back action (`onCancel`) calls
`select(confirmed.cityId, confirmed.zoneId)` to restore the previous choice; if the
directory does not contain it, the confirmed choice is cleared instead.

When a directory refresh succeeds while the feed is open, `App` notices
`selection === null` and reopens the picker, so a deactivated or moved zone cannot
remain the active feed filter. A failed refresh does not clear the confirmed choice;
the customer can keep using it or retry.

## Persistence

`App` creates its store with `createLocationStore()`, and `defaultLocationStore` is
the shared fallback for call sites that do not inject one. Both hold
`{ directory, selection }` in memory only. Nothing is stored under a key, restored
at launch, or synchronised across devices. `expo-secure-store` in `App` is used for
the Supabase session, not for the location.

Persisting the choice is a future change that needs its own design: storage key and
version, migration when a saved zone disappears, a decision about stale names, and
tests for restore/failure. It must not be added by writing the store to secure
storage as a side effect of another change, and it must update this ADR.

## Alternatives considered

| Alternative | Why rejected |
|---|---|
| Three RPCs (governorates, cities, zones) loaded per step | Three round trips on a weak connection for data that fits one response, and three loading states to get wrong |
| Read the geography tables directly from the app | The directory shape and the "active zone only" rule would spread across the client; the RPC keeps the public surface one call (ADR-0013) |
| Keep a hard-coded zone list in the app | Fees and minima are operational data; shipping a build per zone change is not viable |
| Infer the zone from GPS and `coverage_zones.boundary` | No point-in-polygon query, no spatial index, and location permission is a larger product decision; the explicit picker is honest today |
| Persist the choice in secure storage now | Not implemented in PR-A/B/C; doing it without a migration/restore design would create stale names and unhandled removals |
| Trust the client's `zone_id` in the feed | A stale or forged zone would become a generic error; the RPC rejects it with `ZONE_INVALID` and the app can send the customer back to the picker |
| Make the first zone the confirmed choice | The customer did not choose it; a suggestion must not become an address or an order destination |

## Consequences

- Positive: adding a governorate or city is data entry; the app needs no rebuild.
  The picker and the order path read the same active zone rows.
- Positive: the public RPCs expose only display data and keep private restaurant and
  customer fields out of the directory.
- Positive: the app validates locally for a fast, specific error, while SQL remains
  the authority for zone membership and eligibility.
- Negative / cost: the directory is a full read on every launch. It is bounded by
  the number of active zones; a city filter and search step are the next step when
  that stops being small.
- Negative / cost: a confirmed choice is session-only. A returning customer chooses
  again after a restart.
- Negative / cost: changing a zone starts at the governorate step; the current
  choice is shown and preselected, but the customer re-walks the picker.
- Follow-up work: location persistence (separate design), a governorate/city admin
  surface, `cities.governorate_id not null` once every published city has a parent,
  a city filter for the directory, aligning the `governorates` policy with
  ADR-0019, and verifying the `MultiPolygon` boundary branch before a map feature.
- Tests: `supabase/tests/222_customer_locations.test.sql` (18 assertions) pins the
  active/inactive visibility, the city/zone pairing and the `governorates` grant.
  The mobile suites `locationStore`, `useCustomerLocation`, `LocationScreen`, `App`
  and `HomeScreen` cover the client selection, stale-response and empty/error paths.

## Current limits

- No persistence and no cross-device sync; see above.
- No GPS, map picker, point-in-polygon matching or spatial index. `boundary` exists
  but the customer flow never reads it.
- Governorates and cities are seeded by migration; there is no admin screen for
  them. Zones have `admin_save_zone` / `admin_set_zone_active`.
- `cities.governorate_id` remains nullable; an unassigned city is invisible to the
  directory by design.
- `list_public_locations` has no arguments and returns the full active directory.
- `list_city_restaurants` accepts `p_zone = null` and then returns all active
  restaurants without a delivery-zone filter; the customer app always passes the
  confirmed zone, so the null branch is not used by the feed.
- The `governorates` direct-read policy is not MFA-gated for its super-admin branch;
  this does not affect the public directory but is an open consistency item.

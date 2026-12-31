# AGENTS.md

Repository memory for future sessions. Keep it short and factual.

## Commands

- `pnpm verify` — guard + format + lint + typecheck + unit tests + build (must be green before a commit)
- `pnpm db:reset && pnpm db:test` — re-apply migrations and run the pgTAP suite (needs Docker)
- `pnpm db:types` — regenerate `packages/db-types` after any schema change; CI diffs it
- `pnpm --filter @kfs/web dev` — merchant dashboard on :5173 (needs `apps/web/.env.local`)

## Layout

- `apps/web` — restaurant dashboard (React + Vite); `apps/mobile` (Expo RN) is still P8
- `packages/orders` — merchant board logic: realtime merge, actions, error mapping, gateway
- `packages/shared` — money (piastres), order state machine, validation, Arabic i18n
- `packages/design-tokens` — `tokens.json` → CSS variables + typed RN theme
- `packages/db-types` — generated `Database` types (do not edit by hand)
- `supabase/migrations` — forward-only SQL; `supabase/tests` — pgTAP

## Rules that are easy to break

- Never edit an applied migration; add a new one.
- Supabase CLI is pinned to `2.122.1`: 3.x rejects `[inbucket]` in `config.toml`.
- Money columns are immutable after insert (trigger `tg_orders_immutable_money`).
- Append-only tables reject UPDATE/DELETE by trigger; tests rely on this.
- RLS is enabled with no policies until P2. Do not add policies outside P2 scope.
- The secret guard skips `.temp`, `dist`, `coverage`, `.turbo` and `docs`; do not add
  real credentials anywhere.
- Branch flow: `feat/pN-*` branches, no direct pushes to `main`, no force-push.

## P5 orders

- Orders are written only through `place_order`, `update_order_status` and
  `cancel_order`. Never grant INSERT/UPDATE on `orders`, `order_items`,
  `order_item_options`, `order_status_history` or `coupon_redemptions`.
- Money is computed server-side. The payload may carry totals; they are ignored.
  Never trust `subtotal_piastres`/`total_piastres` from a client, and never let a
  discount exceed the subtotal.
- The status matrix lives in `app.order_transition_allowed` and is enforced by
  `tg_orders_status_matrix_guard`. Adding a status means updating the helper, the
  guard, `update_order_status`, the notification trigger and tests `213`/`214`.
- Idempotency: `(customer_id, idempotency_key)` is unique. The replay lookup is an
  optimisation; the unique index is the real guarantee, and the handler must keep
  returning the winning row on `unique_violation`.
- Rate limiting reads `settings['orders.rate_limit_per_minute']` per city with a
  default of five. Do not hardcode limits inside the function body.
- Cancellation windows: customer = pending and under ten minutes; restaurant =
  pending/confirmed/preparing; admin = anything not final. A reason of at least
  three characters is mandatory everywhere.
- Tests in `209`–`214` mutate catalog state as the table owner. Toggle with
  `reset role; set local request.jwt.claims = '';` before the `UPDATE`, then
  restore `set local role authenticated` + claims, otherwise RLS silently updates
  zero rows and the assertion passes for the wrong reason.
- `plan(n)` must match the number of assertions exactly; pgTAP reports a mismatch
  as two extra failed tests, not as a plan error only.

## P6 dashboard

- `apps/web` never writes an order directly. Kitchen steps go through
  `update_order_status`, withdrawals through `cancel_order`; there is no `UPDATE`
  path and no service-role key in the bundle (only `VITE_*` anon values).
- Realtime rows are merged by `mergeOrder`: strictly newer `updated_at` wins,
  equal instants with different content trigger one re-read instead of a guess,
  and an event without `order_items(count)` keeps the count already on screen.
- `updated_at` comparison goes through `parseInstant`; Postgres trims trailing
  zeros, so `2026-12-23T10:00:00+00:00` and `...00.100000+00:00` do not sort as
  strings. Never compare order timestamps with `<` on the raw value.
- The board re-subscribes with jittered exponential backoff (`nextBackoffMs`) and
  re-reads once on recovery; that read is what closes the gap of missed events.
  Do not "fix" a missed event by trusting the socket to replay it.
- `order_contact` is the only merchant read of customer data: one order, staff of
  that restaurant or the city admin. Do not widen it to a list.
- UI tests run in jsdom (`apps/web/src/test`); they inject a fake service and a
  fake channel, so no network or Supabase instance is needed.

## P7 admin console

- `packages/admin` is the console's logic seam: `AdminGateway` (reads + writes),
  `createAdminService` (validation, error mapping, `AdminResult`), `mfa.ts`
  (`nextMfaStep`), `validation.ts` (EGP↔piastres, zone/coupon rules). The
  gateway in `src/gateway/supabase.ts` takes a structural client subset, so the
  package has no runtime dependency on supabase-js.
- Every console write is an RPC: `admin_save_zone`, `admin_set_zone_active`,
  `admin_save_coupon`, `admin_set_coupon_active`, `admin_set_city_active`,
  `admin_set_setting`, `admin_approve_restaurant`,
  `admin_review_restaurant_application`, `admin_grant_role`, `admin_set_blocked`,
  plus `update_order_status`/`cancel_order` for cancellations. No client
  `INSERT`/`UPDATE`.
- Reads are city-scoped in the query *and* by RLS; a super admin passes
  `city_id = null` only where the RPC allows the whole platform.
- The MFA gate is strict and server-side: `app.admin_mfa_ok()` is true only for an
  `aal2` token, so an administrator who never enrolled is refused exactly like one
  on a stale `aal1` token. Enrolment goes through GoTrue's own factor endpoints,
  which cannot write platform data, so there is no "first login" bypass. City RPCs
  call `app.require_admin(city)`, platform RPCs `app.require_super_admin()`; both
  raise `42501 MFA_REQUIRED`. The UI's step machine (`nextMfaStep`) mirrors the
  rule but is not the control.
- Reads follow the same rule (ADR-0019): administrative SELECT branches use
  `app.is_city_admin_mfa(city)` / `app.is_super_admin_mfa()`, while the merchant,
  staff, customer and anonymous branches of those policies stay open. An `aal1`
  token is a customer/staff token. `supabase/tests/218_admin_read_mfa.test.sql` is
  the regression net; `100/101/102/103/105/107/109/203` use `aal2` claims wherever
  they read administrative rows.
- A `for all` policy is also a SELECT policy. When adding a write policy with an
  administrative branch, write it as `insert`/`update`/`delete` and give SELECT its
  own gated policy, or the write policy becomes an ungated read path.
- Writes are RPCs at the grant level too (ADR-0020). `coverage_zones`, `settings`
  and `user_platform_roles` have no client `INSERT`/`UPDATE`/`DELETE` at all;
  `restaurants` has no `INSERT` and no `status` column grant. PostgREST answers
  `42501` for an `aal2` admin as well, so never "fix" a failing admin write by
  re-granting the table — add the capability to the owning RPC.
- `coupons`, `promotions`, `restaurant_invites`, `restaurant_members`,
  `restaurants` (profile columns) and `restaurant_applications` keep their grants
  for the merchant/applicant branch only. Their policies must never carry an
  administrative branch again; the admin goes through the RPC.
- `UPDATE`/`DELETE` need the row to be visible under the SELECT policy; `INSERT`
  does not. That asymmetry is why a read gate alone never closes a write path.
- `admin_revoke_role` pairs with `admin_grant_role`: it refuses self-revocation,
  the last `super_admin`, and the baseline `customer` role. Do not delete role rows
  by hand — the grant is gone.
- `supabase/tests/220_admin_write_hardening.test.sql` is the write-side regression
  net (`aal1` and `aal2` refusals, RPC scope, audit rows, untouched merchant
  paths); `apps/admin/src/test/integration/admin.e2e.test.ts` proves the same over
  real PostgREST.
- `apps/admin` (Vite, port 5174) is a pure presentation layer: `App` owns the
  boot → login → MFA → console stages, screens take `service` + `cityId`, and
  `useAsync` wraps `AdminResult` into loading/error/ready. The client keeps its
  session in `sessionStorage` (`adminAuthOptions`), not `localStorage` — see
  ADR-0018; the CSP header is built but still has to be served at deploy time
  (`docs/security-headers.md`).
- Feature flags are an allow-list in `admin_set_setting`; adding a flag means a
  migration, a `FEATURE_FLAGS` entry and i18n keys. The console refuses paid
  providers by policy — the settings screen states it in Arabic.
- Zone boundaries are stored as GeoJSON pasted into the form; an interactive OSM
  polygon picker is not implemented yet (no map dependency in the bundle).
- Console strings live under `admin.*` and `error.admin.*` in
  `packages/shared/src/i18n/ar.ts`; field errors are translation keys returned by
  `validation.ts` and translated by `Field`.
- Any new privileged RPC must call `app.require_admin`/`app.require_super_admin`;
  `supabase/tests/217_admin_mfa.test.sql` is the regression net that walks every
  privileged entry point at `aal1` and expects `MFA_REQUIRED`. `admin_grant_role`
  and `admin_set_blocked` are super-admin only.
- `apps/admin/src/test/integration/admin.e2e.test.ts` runs against the live stack
  (CI step "Admin console end-to-end"). It enrolls a real TOTP factor from the
  secret GoTrue returns, computes RFC 6238 codes with `node:crypto`, and unenrolls
  in `afterAll`, so it is safe to re-run. `supabase/tests/fixtures_e2e.psql` seeds
  `admin@kfs.test` as a city admin with no factor.
- The live-stack fixtures leave rows behind (zones, orders, factors). pgTAP suites
  that assert exact counts (`100_rls_catalog`, `101_rls_profiles`,
  `102_rls_orders`) fail after an e2e run until `pnpm db:reset` — reset before
  `pnpm db:test` when debugging.

## Environment quirks

- The sandbox may lose `~/.local/bin/pnpm` between sessions; recreate with
  `printf '#!/bin/sh\nexec corepack pnpm "$@"\n' > ~/.local/bin/pnpm && chmod +x ~/.local/bin/pnpm`.
- Docker needs `sudo dockerd` started manually and `sudo chmod 666 /var/run/docker.sock`.

## P2 security model

- Authorization truth lives in the database (`user_platform_roles`, `restaurant_members`),
  never in JWT claims. Helpers in `app.*` read those tables as SECURITY DEFINER.
- Clients have no INSERT/UPDATE on `orders`, `order_items`, `order_item_options`,
  `order_status_history`, `coupon_redemptions` or `audit_log`. Order writes are RPC-only (P5).
- Adding a table means adding: grants in a migration, at least one policy, and a row in
  `111_rls_coverage` expectations. `supabase test db` fails otherwise.
- Never add `using (true)` to a policy on private data, and never grant write on
  financial tables to `anon`/`authenticated`.
- RLS tests switch role with `set local role authenticated` + `set local request.jwt.claims`;
  reset both (`reset role; set local request.jwt.claims = '';`) before the next block.
- Test helpers: `supabase/tests/fixtures_rls.psql` (two cities, two restaurants, five roles).

## P3 authentication

- Signup roles are assigned by `public.handle_new_user()`; never read a role from
  JWT metadata or from client payloads. `sanitizeSignupMetadata` drops them anyway.
- Every authenticated policy path goes through `app.uid()`, which returns NULL for
  blocked accounts. Never use `auth.uid()` in new policies.
- Restaurant onboarding = application + admin approval. Do not create restaurants
  or memberships from the client.
- Invites store only `token_hash`; acceptance checks email, expiry and single use.
- Client code must use `@kfs/auth` (validation, Arabic errors, session storage)
  instead of calling `supabase.auth` directly.
- RLS tests must keep using `set local role` + `request.jwt.claims`; never the
  service-role key.

## P4 catalog

- Public reads go through `search_catalog` and `get_public_restaurant` (both
  `SECURITY DEFINER` with explicit `status = 'active'` filters). Do not expose
  `restaurants`/`menu_items` to `anon` directly.
- Search scores are `numeric` rounded to four decimals; the keyset cursor is
  `score,id`. Never build cursors on the client — pass `next_cursor` back.
- Option writes resolve the restaurant through the parent row (`menu_item_id`,
  `group_id`). A policy that reads the row being inserted cannot work in
  `WITH CHECK`.
- Uploads: `public-assets` only under `restaurants/{restaurant_id}/{kind}/`, webp
  or jpg/png, ≤ 5 MB, extension must match the declared MIME type.
  `public_assets_guard` runs `AFTER INSERT` so RLS decides authorization first.
- Client code uses `@kfs/catalog` and `@kfs/media`; the QR code points at
  `/r/{slug}` and must be built from an https origin.

## P8 customer app (Expo)

- `apps/mobile` is the customer app: `src/App.tsx` is the only module that builds
  the Supabase client and the services; screens receive them as props. Keep new
  screens on the same rule — no `supabase` import inside a component.
- Metro must keep pnpm's hierarchical lookup. `disableHierarchicalLookup = true`
  breaks the bundle (`Unable to resolve "invariant"` from react-native).
  `apps/mobile/metro.config.js` only adds `watchFolders` and `nodeModulesPaths`.
- `list_city_restaurants` (migration `20261228130000`) returns
  `next_cursor` **only** on the last row of a page that has a following page;
  `NULL` means stop. The client never counts rows to guess `hasMore`.
- `useHomeFeed` separates `error` (first page failed, nothing to show) from
  `moreError` (a later page failed, the rows on screen stay valid) and exposes
  `refreshing` so `RefreshControl` does not spin during the first load.
- `pnpm db:types` writes through `packages/db-types/scripts/generate.mjs`: temp
  file + `assertComplete` + rename. Never go back to `supabase gen types > file`
  — a failed run truncated the file and broke every import.

### Customer location (P8.1)

- The location directory is server data: use `CatalogService.locations()` through
  `useLocations`/`useCustomerLocation`. Do not query `governorates`, `cities` or
  `coverage_zones` from the app, and do not add a second directory implementation.
- `findSelection(directory, cityId, zoneId)` is the only validator. Do not build a
  `LocationSelection` from raw ids; `null` means the pair is gone and the customer
  must choose again. The server re-checks the zone in `list_city_restaurants` and
  `place_order`, so the client check is for a useful error, not authority.
- Only `onConfirm` → `store.select` promotes a zone to a confirmed choice. The first
  zone is a suggestion; never present it as the customer's address.
- The location store (`createLocationStore` / `defaultLocationStore`) is in memory
  only. It does not survive an app restart and does not sync across devices. Add
  persistence as a separate design (and update ADR-0021), not by quietly writing
  `expo-secure-store`.
- The feed always passes the confirmed `zoneId`. `list_city_restaurants` is the
  eligibility filter: never show a restaurant without a `restaurant_delivery_zones`
  row for that zone, and never treat `delivery_fee_piastres = NULL` as free.
- Restaurant money comes from `restaurant_delivery_zones`, not `coverage_zones`.
  The card minimum is `max(restaurant.min_order_piastres, zone_min_order_piastres)`;
  the order path uses the same per-zone row. Do not compute prices on the client.
- Keep the public read path: `list_public_locations` and `list_city_restaurants` are
  `SECURITY DEFINER`, `search_path = ''`, and granted to `anon`/`authenticated`.
  Do not grant direct table reads or writes to make an app query work (ADR-0013/0020).
- Any change to the picker, store, feed location key or zone-aware card needs the
  matching tests (`locationStore`, `useCustomerLocation`, `LocationScreen`, `App`,
  `HomeScreen`). Do not change the location ADR without a new one.

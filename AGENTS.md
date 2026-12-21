# AGENTS.md

Repository memory for future sessions. Keep it short and factual.

## Commands

- `pnpm verify` — guard + format + lint + typecheck + unit tests + build (must be green before a commit)
- `pnpm db:reset && pnpm db:test` — re-apply migrations and run the pgTAP suite (needs Docker)
- `pnpm db:types` — regenerate `packages/db-types` after any schema change; CI diffs it

## Layout

- `apps/` — customer (Expo RN), restaurant and admin consoles (React + Vite); empty until P6–P8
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

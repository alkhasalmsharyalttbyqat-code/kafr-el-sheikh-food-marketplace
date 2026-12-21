# KFS Market — سوق كفر الشيخ

Arabic-first food marketplace and delivery platform for Kafr El-Sheikh, Egypt.

> **Status:** Phases P0–P6 complete, P7 (admin console) delivered. The customer
> app (P8) is still ahead. No paid service is used.

## What this repository is

A pnpm + Turborepo monorepo. At P0 it contains the shared foundation only:

```
apps/
  web/                    Restaurant dashboard (React + Vite, P6)
  admin/                  Admin console (React + Vite, P7)
packages/
  design-tokens/          Single source of truth for colors, type, spacing, motion
  shared/                 Money, order state machine, validation, env guard, i18n (ar)
  orders/                 Merchant order board: realtime merge, actions, error mapping
  admin/                  Admin console logic: gateway, validation, error mapping, MFA steps
  auth/                   Auth service: sessions, roles, MFA status, error mapping
  catalog/                Search, public restaurant page, QR, menu schemas
  media/                  Upload validation and WebP pipeline
  eslint-config/          Shared flat ESLint config
  tsconfig/               Shared TypeScript presets
supabase/                 Local Supabase config, migrations, pgTAP tests
scripts/                  Repository guards (zero-cost / secret guard)
docs/                     ADRs, secrets policy
.github/                  CI, security scanning, Dependabot, CODEOWNERS
```

## Requirements

- Node.js >= 20.11 (`.nvmrc` pins 22)
- pnpm >= 9 (`corepack enable`)

## Quick start

```bash
corepack enable
pnpm install
pnpm tokens:build     # generates packages/design-tokens/dist
pnpm verify           # guard + format + lint + typecheck + test + build
```

## Scripts

| Script | Purpose |
|---|---|
| `pnpm build` | Build all packages (Turbo) |
| `pnpm typecheck` | Strict TypeScript check |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm lint` | ESLint (flat config) |
| `pnpm format:check` | Prettier check |
| `pnpm guard:paid-keys` | Blocks paid-provider keys and `service_role` leaks |
| `pnpm verify` | Everything CI runs |
| `pnpm db:start` | Start the local Supabase stack (Docker) |
| `pnpm db:reset` | Re-apply every migration + seed from scratch |
| `pnpm db:test` | Run the pgTAP suite |
| `pnpm db:types` | Regenerate `packages/db-types` from the local schema |

## Database (P1)

The schema lives in `supabase/migrations` (forward-only) and is covered by 72
pgTAP assertions in `supabase/tests`.

```bash
pnpm db:start     # first run pulls the Supabase images
pnpm db:reset     # migrations + seed, from an empty database
pnpm db:test      # constraints, money, city isolation, append-only, RLS baseline
pnpm db:types     # refresh packages/db-types/src/database.types.ts
```

| Area | Tables |
|---|---|
| Geography | `cities`, `coverage_zones`, `addresses` |
| Identity | `profiles`, `user_platform_roles`, `restaurant_members`, `restaurant_invites` |
| Catalog | `restaurants`, `restaurant_hours`, `restaurant_delivery_zones`, `menu_categories`, `menu_items`, `option_groups`, `option_choices` |
| Orders | `orders`, `order_items`, `order_item_options`, `order_status_history` |
| Promotion | `coupons`, `promotions`, `coupon_redemptions` |
| Engagement | `favorites`, `device_tokens`, `notifications` |
| Platform | `outbox_events`, `audit_log`, `settings` |
| Privacy | `order_location_shares`, `driver_location_shares`, `consent_log`, `usage_snapshots` |

Rules the database enforces itself:

- money is `bigint` piastres, `total = subtotal + delivery_fee - discount`
- order money and ownership columns are immutable after insert
- every operational row is scoped to one `city_id`; cross-city links are rejected by triggers
- `order_status_history`, `audit_log` and `consent_log` are append-only
- addresses never store coordinates; exact locations live only in `order_location_shares` with an expiry
- every table has RLS enabled (deny-by-default); policies and GRANT/REVOKE land in P2

The Supabase CLI is pinned to `2.122.1` everywhere (CLI 3.x renamed `[inbucket]`
and would refuse the current `config.toml`).

## Security (P2)

- `app` schema holds the authorization helpers (`app.is_restaurant_member`,
  `app.is_city_admin`, `app.can_read_order`, ...). All are `SECURITY DEFINER`
  with `search_path = ''`; `anon`/`authenticated` only get EXECUTE because the
  policies evaluate them as the caller.
- 55 RLS policies implement the section 10.2 role matrix over all 31 tables.
- Default Supabase grants are revoked. `anon` keeps SELECT on the public catalog
  only; financial and audit tables are read-only for clients, and orders are
  written through RPC in P5.
- Guard triggers block self-escalation: restaurant status/rating (admin only),
  `profiles.is_blocked` (platform only), changing your own membership role and
  removing the last owner.
- Storage: `public-assets` (public read, restaurant-manager write) and
  `private-docs` (admin read, restaurant write), both path-scoped to
  `restaurants/{id}/...`.
- Realtime streams `orders`; Postgres Changes applies the same RLS policies.
- Audit triggers record every change to cities, zones, restaurants, teams,
  platform roles, coupons, promotions and settings.
- Location sharing (D-08) stops the moment an order is delivered, cancelled or
  rejected, and the coordinates are wiped.

| Test suite | Covers |
|---|---|
| `100_rls_catalog` | anonymous browsing, hidden draft restaurants |
| `101_rls_profiles` | self-service profile, admin scope, no self-escalation |
| `102_rls_orders` | customer / staff / admin / super scopes, write denial |
| `103_rls_restaurant_ops` | owner/manager edits, staff read-only, cross-restaurant denial |
| `104_rls_team` | team management, owner protection, self-role change |
| `105_rls_admin` | city vs platform scope, settings, coupons, role grants |
| `106_rls_privacy` | location share expiry/revocation, consent log |
| `107_rls_storage` | bucket path policies |
| `108_rls_grants` | GRANT/REVOKE matrix |
| `109_audit` | audit trail contents and immutability |
| `110_helpers` | authorization helpers |
| `111_rls_coverage` | no table without RLS, no grant without a policy |

## Authentication (P3)

**Model:** email + password with mandatory email confirmation, 8-character
minimum, Arabic transactional templates and TOTP MFA for administrators. No SMS,
no OAuth, no paid provider; locally the mail lands in Inbucket
(`http://127.0.0.1:54324`).

**Roles come from the database, never from the client.**

- `handle_new_user()` (trigger on `auth.users`) creates the profile and assigns
  `customer`. `raw_user_meta_data.role` is ignored, and `@kfs/auth` strips
  privileged keys from signup metadata before sending it.
- Restaurant ownership is granted only by city administration after reviewing a
  `restaurant_applications` row (`admin_review_restaurant_application`).
- Team roles come from single-use, email-bound, expiring invites
  (`accept_restaurant_invite`).
- Platform roles are granted by a super admin only (`admin_grant_role`).
- Blocking (`admin_set_blocked`) sets `profiles.is_blocked` and bans the auth
  user; `app.uid()` then returns NULL, so RLS denies everything.

**Surfaces stay separate:** the customer app never renders admin or restaurant
tooling (`canOpenAdminConsole`, `canOpenRestaurantPortal` in `@kfs/auth`), the
restaurant portal signs up owners who submit a join request, and the admin
console reviews those requests.

```ts
import { createAuthService, createWebSessionStore } from '@kfs/auth';
import { createSupabaseAuthGateway } from '@kfs/auth/supabase';

const auth = createAuthService({
  gateway: createSupabaseAuthGateway(supabase),
  store: createWebSessionStore(sessionStorage),
});
```

| Test suite | Covers |
|---|---|
| `200_auth_signup` | profile + customer role on signup, metadata cannot escalate |
| `201_restaurant_applications` | submit, isolation, approve, owner grant, immutability |
| `202_invites` | single use, expiry, email binding, anonymous denial |
| `203_roles_and_block` | role grants, city scope, blocking/unblocking |
| `packages/auth/test` | validation, error mapping, sessions, roles, service flows |

## Catalog and restaurants (P4)

**Search is Arabic-first and runs in Postgres.** `search_catalog(query, city_id,
limit, cursor)` blends `pg_trgm` similarity with `simple` full-text ranking and
returns restaurants and dishes in one keyset-paginated list. `simple` is used
because Arabic stemming is not available; trigram similarity covers spelling
variants and prefixes. Only `active` restaurants, active categories and
available dishes are reachable, and the function is `SECURITY DEFINER` with an
explicit filter instead of relying on the caller's RLS.

**The public page is one call.** `get_public_restaurant(slug)` returns the
restaurant, its hours, delivery zones and the full menu with option groups and
choices, ready for the customer app and for the QR landing page
`/r/{slug}`.

**Menu writes are guarded in three layers:** RLS by restaurant membership,
constraints in the schema (`price_piastres >= 0`, https image URLs, one row per
weekday), and triggers that keep a restaurant inside its own city's coverage
zones. Option groups and choices resolve the restaurant through their parent
row, which fixes an insert path that P2 had closed by accident.

**Uploads are constrained twice.** The bucket enforces the declared MIME type;
`public_assets_guard` enforces the path contract
`restaurants/{restaurant_id}/{kind}/{random}.webp`, an extension that matches
the type, and a 5 MB ceiling. `@kfs/media` reads the magic bytes before the
upload, converts to WebP with an injected transformer, and never sends the
original file name.

**Administration** approves or suspends a restaurant through
`admin_approve_restaurant` (city admin or super admin, audited), and owners open
or close the shop through `set_restaurant_accepting`.

```ts
import { createCatalogService, restaurantQrSvg, publicRestaurantUrl } from '@kfs/catalog';
import { createSupabaseCatalogGateway } from '@kfs/catalog/supabase';
import { prepareWebpUpload } from '@kfs/media';

const catalog = createCatalogService({
  gateway: createSupabaseCatalogGateway(supabase),
});
const page = await catalog.publicPage('koshary-el-sheikh');
```

| Test suite | Covers |
|---|---|
| `204_catalog_crud` | menu, options, hours and zones under RLS; city-scoped zones |
| `205_catalog_search` | Arabic matching, visibility rules, city filter, pagination |
| `206_public_page` | payload shape, hidden categories, draft/suspended 404s |
| `207_storage_guard` | path contract, type/extension match, size limit, RLS |
| `208_restaurant_approval` | approval, suspension, audit trail, open/close toggle |
| `packages/media/test` | MIME sniffing, validation, path building, WebP pipeline |
| `packages/catalog/test` | search input, schemas, payload parsing, QR, service errors |

## Orders and cash on delivery (P5)

**One call places an order.** `place_order(payload, idempotency_key)` is the only
write path. It re-reads the shop, the zone and every dish inside the same
transaction, so the client cannot influence money: `subtotal_piastres`,
`delivery_fee_piastres`, `discount_piastres` and `total_piastres` in the payload
are ignored, and the totals come back computed. The response carries the order
number (`KFS-000123`), the applied discount and a `replayed` flag.

**Every rejection has a code.** The RPC raises `AUTH_REQUIRED`, `CART_EMPTY`,
`CART_TOO_LARGE`, `ITEM_INVALID`, `ITEM_UNAVAILABLE`,
`OPTION_SELECTION_INVALID`, `RESTAURANT_UNAVAILABLE`, `RESTAURANT_CLOSED`,
`ZONE_NOT_SERVED`, `MIN_ORDER_NOT_MET`, `COUPON_INVALID`, `COUPON_MIN_ORDER`,
`COUPON_EXHAUSTED`, `COUPON_USED`, `ADDRESS_INVALID`, `ADDRESS_ZONE_MISMATCH`,
`CITY_MISMATCH`, `NOTE_TOO_LONG`, `IDEMPOTENCY_KEY_INVALID`,
`FULFILLMENT_UNSUPPORTED` and `RATE_LIMITED`; the lifecycle adds
`ORDER_NOT_FOUND`, `FORBIDDEN`, `STATUS_INVALID`, `STATUS_UNCHANGED`,
`ORDER_TRANSITION_NOT_ALLOWED`, `CANCEL_WINDOW_CLOSED`, `CANCEL_NOT_ALLOWED`,
`CANCEL_REASON_REQUIRED` and `ORDER_ALREADY_CLOSED`. Clients map these to Arabic
copy instead of parsing messages.

**Retries are safe.** `(customer_id, idempotency_key)` is unique. A repeat call
returns the first order with `replayed = true`; a lost race surfaces as the same
unique violation, which the function turns into the winning row. A call that
fails halfway leaves nothing behind: the order, its lines, the coupon redemption,
the status history and the outbox event share one transaction.

**Coupons are validated twice.** `validate_coupon(code, subtotal, restaurant)`
answers "would this work?" without consuming anything, and `place_order` applies
the same rules again under a row lock: window, city, restaurant binding, minimum
order, global and per-user limits. Percentage coupons are capped by
`max_discount_piastres`, fixed coupons never exceed the subtotal, and cancelling
an order releases its quota.

**The lifecycle is a fixed matrix.** `app.order_transition_allowed` lists the
nine legal moves; `tg_orders_status_matrix_guard` enforces them even for a direct
`UPDATE`, and `update_order_status` adds the role check (staff of the shop, city
admin, super admin) plus the audit, history and outbox rows. `cancel_order` adds
the policy: a customer may withdraw a pending order within ten minutes, the
restaurant may cancel until the order leaves, administration may cancel until it
is final, and a reason of at least three characters is always required. Delivery
wipes the shared location through the existing trigger.

**Rate limiting is configuration.** `app.order_rate_limit(city)` reads
`settings['orders.rate_limit_per_minute']` for the city and falls back to five
orders per minute, then `place_order` counts the customer's orders in the last
minute and raises `RATE_LIMITED` (`53400`).

| Test suite | Covers |
|---|---|
| `209_place_order` | happy path, server-side pricing, snapshots, trail, outbox, audit |
| `210_place_order_guards` | every rejection code, rate limit, no partial writes |
| `211_order_money` | forged totals, coupon caps, scope, limits, `validate_coupon` |
| `212_order_idempotency` | replay, unique index, rollback on a late failure |
| `213_order_status` | matrix, role checks, timestamps, audit and outbox per step |
| `214_cancel_order` | customer window, restaurant and admin limits, trail |

## Restaurant dashboard (P6)

`apps/web` is the merchant console: the live order board, the order sheet, and
the actions the database allows.

```bash
cp apps/web/.env.example apps/web/.env.local   # URL + anon key of the local stack
pnpm --filter @kfs/web dev                     # http://localhost:5173
```

**The screen is a view of the server, not a second source of truth.** Orders are
read through RLS (`orders`, `order_items`, `order_item_options`,
`order_status_history`), and every write goes through the P5 RPCs:
`update_order_status` for the kitchen steps and `cancel_order` for a withdrawal.
There is no `UPDATE` path, no service-role key, and no client-side permission
check that the database does not repeat.

**Live, but never out of order.** `subscribeToBoard` listens to
`postgres_changes` on `orders`, filtered by `restaurant_id` — Realtime applies the
same RLS policies, so the filter is a convenience. `mergeOrder` accepts a row only
when its `updated_at` is strictly newer, compares timestamps at microsecond
precision (Postgres trims trailing zeros, so strings cannot be compared), keeps
the known line count when the event omits it, and asks for a single re-read when
two different rows share an instant instead of guessing.

**A drop is visible and self-healing.** `reduceConnection` drives the indicator
(`connecting` → `live` → `reconnecting`/`offline`), the board re-subscribes with
jittered exponential backoff, and the first successful subscribe after a drop
triggers one server read, which is what replaces the events missed while offline.

**One extra read, tightly scoped.** `order_contact(order_id)` returns the
customer's name and phone for one order, only to the staff of the restaurant that
owns it (or the city administrator). `profiles` stays closed to merchants.

| Test suite | Covers |
|---|---|
| `packages/orders/test/merge` | newer/stale/duplicate/ambiguous events, snapshots |
| `packages/orders/test/connection` | indicator states, resync-once, backoff bounds |
| `packages/orders/test/gateway` | queries, RPC arguments, channel filter, unsubscribe |
| `apps/web/src/test/useMerchantBoard` | live insert/update, ignored stale events, reconnect, actions |
| `apps/web/src/test/BoardScreen` | board, toasts, details panel, connection pill |
| `apps/web/src/test/App` | sign-in, no membership, restaurant picker |
| `215_order_contact` | staff, owner, manager, other shop, customers, admins, anon |

## Admin console (P7)

`apps/admin` (`@kfs/admin-web`) is the city administration console: geography,
restaurants, orders, coupons, users, the audit trail and platform settings.

```bash
cp apps/admin/.env.example apps/admin/.env.local   # URL + anon key of the local stack
pnpm --filter @kfs/admin-web dev                   # http://localhost:5174
```

**Nothing reaches the database without a second factor.** Boot resolves the
session, then `mfaStatus()` decides the gate: no verified factor → enrollment
(QR + secret), a factor but an `aal1` token → challenge, `aal2` → console. The
SQL side repeats the check: `app.require_admin` refuses a write from an enrolled
admin on `aal1` with `42501 MFA_REQUIRED`, so the screen is not the control.

**Every write is an RPC** (`admin_save_zone`, `admin_set_zone_active`,
`admin_save_coupon`, `admin_set_coupon_active`, `admin_set_city_active`,
`admin_set_setting`, `admin_approve_restaurant`, `admin_set_blocked`,
`admin_grant_role`, and `update_order_status`/`cancel_order` for orders). Each
one resolves the caller's role and city, validates, and appends an `audit_log`
row — the console's audit screen reads that table.

**The console logic is a package, not a component tree.** `@kfs/admin` holds the
gateway interface, validation (`toZonePayload`, `toCouponPayload` in piastres),
error mapping to Arabic copy, and the MFA step machine; `apps/admin` only renders
it. The gateway accepts a structural client subset, so the package needs no
`supabase-js` at runtime and the app tests inject a fake gateway.

**Feature flags are an allow-list.** `admin_set_setting` rejects unknown keys, so
a typo cannot silently create a flag nobody reads. The settings screen states the
zero-cost rule in Arabic: no paid provider can be enabled from here.

| Test suite | Covers |
|---|---|
| `packages/admin/test/validation` | EGP↔piastres, zone/coupon rules, payload shape |
| `packages/admin/test/service` | read scoping, write delegation, Arabic error mapping |
| `packages/admin/test/gateway` | queries, RPC names and arguments, error unwrapping |
| `apps/admin/src/test/App` | boot, login, MFA enroll/challenge, non-admin lockout |
| `apps/admin/src/test/screens` | zone/coupon forms, approvals, cancel reason, flags |
| `apps/admin/src/test/admin-journey` | approve → zone → coupon → flag → audit, end to end |
| `216_admin_ops` | city scope, audit trail, MFA gate, flags, zone/coupon toggles |
| `apps/admin/src/test/integration` | live stack: sign-in, real TOTP enrollment, aal1 refusal, RPC write, audit |

## Architecture decisions already fixed

- Expo + React Native + TypeScript (customer app), React + Vite + TypeScript (console)
- Supabase (PostgreSQL, Auth, RLS, Realtime, Storage, Edge Functions)
- Modular monolith, no microservices
- Arabic + RTL first; money in piastres; `city_id` from day one
- Email + password auth; SMS deferred and disabled by default
- Cash on delivery; delivery is the restaurant's responsibility
- Zero-cost: no paid service, no domain purchase, no store fees

See `docs/adr/` for the full decision log.

## Zero-cost policy

`pnpm guard:paid-keys` fails the build when a paid provider credential, a
`service_role` key, or a paid-provider environment variable appears in the
repository. Free-tier limits are documented as estimates and must be verified
before relying on them; they are not unlimited and not guaranteed.

## License

Proprietary. See `LICENSE`.

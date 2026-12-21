# KFS Market — سوق كفر الشيخ

Arabic-first food marketplace and delivery platform for Kafr El-Sheikh, Egypt.

> **Status:** Phase P0 (foundation) complete. No application screens yet — those start
> in P6/P7/P8 per the architecture roadmap. No paid service is used.

## What this repository is

A pnpm + Turborepo monorepo. At P0 it contains the shared foundation only:

```
apps/                     Application shells (created in P6/P7/P8)
packages/
  design-tokens/          Single source of truth for colors, type, spacing, motion
  shared/                 Money, order state machine, validation, env guard, i18n (ar)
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

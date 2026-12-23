# 0019 · Administrative reads need the second factor too

- Status: Accepted
- Date: 2026-12-26
- Supersedes part of: [ADR-0017](./0017-admin-writes-are-rpcs-behind-mfa.md)

## Context

ADR-0017 put every administrative **write** behind `aal2`, and its follow-up
section recorded the read side as open: the RLS policies answered to
`app.is_city_admin` / `app.is_super_admin` alone, so a city administrator holding
an `aal1` token — a password, no challenge — could still read:

- the whole `audit_log` of their city, including actor ids and before/after payloads;
- every `orders` row of the city, with customer id, address snapshot and totals;
- the `profiles` of every customer who ordered in the city, including phone numbers;
- `restaurant_applications` waiting for a decision, with applicant phone and address;
- the private documents bucket (`private_docs`), i.e. merchant licences and contracts;
- draft and suspended restaurants with their menus, hours, promotions and staff;
- `settings` overrides, inactive cities and zones, and every role row for a super admin.

A second defect surfaced while fixing the first: **a `for all` policy is also a
SELECT policy**. Six write policies carried an admin branch, so gating the SELECT
policies alone would have changed nothing:

| Policy (before) | Table | Read leak it created |
|---|---|---|
| `cities_write_super` | `cities` | super admin reads every city, active or not |
| `coverage_zones_write_admin` | `coverage_zones` | city admin reads inactive zones |
| `coupons_write` | `coupons` | city admin reads every coupon of the city |
| `promotions_write` | `promotions` | city admin reads inactive promotions |
| `restaurant_invites_all` | `restaurant_invites` | super admin reads invite emails |
| `user_platform_roles_write_super` | `user_platform_roles` | super admin reads every role row |

## Decision

1. Two helpers hold the read rule: `app.is_city_admin_mfa(city)` and
   `app.is_super_admin_mfa()` — the existing role test **and** `app.admin_mfa_ok()`.
   They mirror `app.require_admin` / `app.require_super_admin`, so reads and writes
   answer the same question.
2. Every administrative SELECT branch uses them. Merchant, staff, customer and
   anonymous branches are untouched: staff keep reading their own restaurant's
   orders and menu without a second factor, and a customer keeps their own order.
3. The six `for all` policies are split into `INSERT` / `UPDATE` / `DELETE` with the
   same expressions. Write behaviour is unchanged by this decision; what disappears
   is the accidental SELECT they granted. `restaurant_invites` gains an explicit
   SELECT policy that is gated.
4. `app.is_city_admin_mfa` is executable by `anon` because the same policies are
   evaluated for anonymous catalog reads and Postgres checks EXECUTE per role; for
   `anon` it answers false.

## Alternatives considered

| Alternative | Why rejected |
|---|---|
| Make `app.is_city_admin` itself require `aal2` | It is also the role test inside `app.require_admin`, which would then answer `FORBIDDEN` instead of `MFA_REQUIRED`, and the console's error mapping and pgTAP codes would regress |
| Gate only `audit_log` and `profiles` | The other paths leak the same class of data (orders carry the address, applications carry the phone); a partial gate teaches the wrong rule |
| Enforce in the console only | Bypassable with any HTTP client (ADR-0013) |
| Split every `for all` policy in the schema | Merchant-only policies (`menu_items_write`, …) leak nothing administrative; the diff stays on the six that do |
| Gate the write branches in the same change | It changes write authorisation for tables that have no RPC yet (restaurant staff management, restaurant status); that decision needs its own review — recorded below |

## Consequences

- Positive: an `aal1` token is now a customer/staff token. It can still place an
  order, read its own data and read the public catalog; it cannot see one
  administrative row.
- Positive: the assurance rule lives in two helpers instead of nineteen policies.
- Negative / cost: an administrator must finish the challenge before the console's
  first screen loads; the console already did this, so no UI change was needed.
- Negative / cost: `supabase/tests/{100,101,102,103,105,107,109,203}` now use `aal2`
  claims where they exercise an administrative read, and `218_admin_read_mfa.test.sql`
  is the regression net (72 assertions, both levels, cross-city, all roles).
- Closed by [ADR-0020](./0020-administrative-writes-need-rpcs.md): the write
  branches of the split policies answered to the role alone, and `INSERT` is never
  filtered by a SELECT policy, so an `aal1` administrator could still write
  `coverage_zones`, `settings`, `user_platform_roles`, `coupons`, `promotions`,
  `restaurants`, `restaurant_applications` and `restaurant_members` directly. Those
  grants are revoked or narrowed, and each administrative write now belongs to an
  RPC. Note the asymmetry this ADR relies on: `UPDATE`/`DELETE` need the row to be
  visible under the SELECT policy, `INSERT` does not.

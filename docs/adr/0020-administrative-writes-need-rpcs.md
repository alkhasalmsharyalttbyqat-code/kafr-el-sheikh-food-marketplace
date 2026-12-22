# 0020 · Administrative writes go through RPCs, and the table grants say so

- Status: Accepted
- Date: 2026-12-27
- Completes: [ADR-0017](./0017-admin-writes-are-rpcs-behind-mfa.md) and the "Still open" item of [ADR-0019](./0019-admin-reads-need-aal2.md)

## Context

ADR-0017 made the *console* write through RPCs. It did not make the *database*
require it. The write policies still answered to `app.is_city_admin()` /
`app.is_super_admin()` — the role, not the assurance level — and the grants still
allowed the write. Two probes on the live schema settled the question.

First, `aal1` was enough for administrative writes. With a city admin's password
and no TOTP challenge:

| Statement (aal1) | Result before ADR-0020 |
|---|---|
| `insert into coverage_zones ...` | 1 row |
| `update coverage_zones set name_ar = ...` | 1 row |
| `insert into settings ('features.probe_flag', true)` as super admin | 1 row |
| `insert into user_platform_roles (..., 'super_admin')` as super admin | 1 row |

The last one is privilege escalation: an `aal1` session could mint a new super
admin, or hand itself one, without ever proving the second factor.

Second, the read gate from ADR-0019 did not cover writes, and the reason is
PostgreSQL semantics, not a policy mistake:

- `UPDATE` / `DELETE` require the row to be **visible under the SELECT policy**
  (the command has to read the row it rewrites). A probe confirmed it: an `aal1`
  admin updated an *active* zone (visible) but matched zero rows on an *inactive*
  one (hidden). So ADR-0019 narrowed direct writes by accident — it did not close
  them. Every row an `aal1` admin could still read, they could still rewrite.
- `INSERT` never consults a SELECT policy at all, which is why the escalation above
  worked on a table whose reads were already gated.

A third, smaller defect came out of the grant audit: `restaurant_applications` was
created after the least-privilege matrix ran, so it inherited Supabase's default
`GRANT ALL` and `authenticated` held `TRUNCATE`. `TRUNCATE` is not subject to RLS.

## Decision

A direct table write is a **self or merchant** operation. Every administrative
write is an RPC that checks role, city and assurance level, and leaves an audit
row. The database enforces the first half with grants, not with convention.

1. **Revoke where the administrator was the only writer.**
   `coverage_zones`, `settings`, `user_platform_roles` lose
   `INSERT`/`UPDATE`/`DELETE`; `restaurants` loses `INSERT` and the `status`
   column grant. PostgREST now answers `42501` before RLS is consulted, so an
   `aal2` admin is refused exactly like an `aal1` one — the second factor buys the
   RPC, never the table.
2. **Narrow where a merchant or applicant shares the table.** `coupons`,
   `promotions`, `restaurant_invites`, `restaurant_members`, `restaurants`
   (profile columns) and `restaurant_applications` keep their grants, and their
   policies drop the administrative branch. A city admin can no longer rewrite a
   merchant's coupon; `admin_save_coupon` can.
3. **One RPC owns each administrative capability.** `admin_save_zone`,
   `admin_set_zone_active`, `admin_set_setting`, `admin_set_city_active`,
   `admin_save_coupon`, `admin_set_coupon_active`, `admin_approve_restaurant`,
   `admin_review_restaurant_application`, `admin_grant_role`,
   `admin_set_blocked`, and the new `admin_revoke_role`.
4. **`admin_revoke_role` exists because a grant must be revocable.** Removing the
   direct grant on `user_platform_roles` without it would have left a role
   impossible to take back. It refuses to revoke the caller's own `super_admin`
   row, refuses to remove the last one, and refuses to touch the baseline
   `customer` row.
5. **Stray privileges are revoked.** `TRUNCATE`, `REFERENCES` and `TRIGGER` are
   removed from `restaurant_applications`, and `DELETE` (which had no policy).

## Alternatives

- **Gate the write policies with `app.admin_mfa_ok()` and keep the grants.** The
  smaller diff, and it does stop `aal1`. Rejected because the capability stays one
  `GRANT` away from returning, because it leaves no single place that validates
  input (a city admin could still set a negative delivery fee or a coupon with no
  expiry), and because a policy cannot audit or normalise what it lets through.
- **Revoke everything and expose a generic `admin_write(table, patch)` RPC.** One
  function to audit, but it re-implements a table API inside a security-definer
  function and moves validation into a dispatcher. Rejected: the explicit RPC per
  capability is the smaller attack surface and reads better in a diff.
- **Trust the console.** The console already only calls RPCs. Rejected: the console
  is not the boundary; the anon key plus a stolen password is (ADR-0013).
- **Keep `service_role` for administrative writes.** Forbidden by ADR-0009.

## Consequences

- The blast radius of a stolen password drops to "a customer/staff session", which
  is what ADR-0019 already established for reads and this ADR establishes for
  writes. Escalation through `user_platform_roles` now requires the second factor.
- `INSERT` on `restaurant_applications` stays with `authenticated`: applying is a
  customer action, and the guard trigger still limits the applicant to `pending`.
  Withdrawing stays too, through the narrowed `restaurant_applications_update`.
- City-wide **promotions** and super-admin **team/invite management** no longer
  have a direct write path. No screen and no RPC used them; if the product needs
  them, the next step is `admin_save_promotion` and an `admin_*` member RPC, not a
  restored grant.
- Tests that encoded the old contract moved with it: `103` (status through
  `admin_approve_restaurant`), `105` (zones/settings/roles through RPCs, plus the
  direct-write refusals), `109` (audit of the suspension), `201` (re-deciding a
  decided application). `supabase/tests/220_admin_write_hardening.test.sql` is the
  regression net: grant refusals at `aal1` and `aal2`, policy refusals for the
  shared tables, every RPC with its city scope and audit row, and the untouched
  merchant/applicant/customer paths. `apps/admin/src/test/integration` adds the
  same proof over real PostgREST.
- Deleting a role row is now audited by `user_platform_roles_audit`, like grants
  already were.
- `docs/security-headers.md` and the CSP work are unaffected; no client bundle
  changes, no new key, still zero-cost (ADR-0012).

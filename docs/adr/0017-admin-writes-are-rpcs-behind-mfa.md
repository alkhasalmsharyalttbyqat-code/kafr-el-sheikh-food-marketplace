# ADR-0017: Admin writes are RPCs behind an MFA gate

- **Status:** Accepted
- **Date:** 2026-12-24
- **Deciders:** Engineering

## Context

The admin console (P7) edits the platform: coverage zones and their fees, coupons,
restaurant approval, order cancellation, user blocking, city activation and feature
flags. These are the rows that decide what customers pay and who may sell. A stolen
admin password alone must not be enough to change them, and a compromised browser
must not be able to write them directly.

The client already holds only the anon key (ADR-0009) and RLS is the authorization
boundary (ADR-0013), so the question is where the extra rules live.

## Decision

1. Every console write is a `security definer` RPC: `admin_save_zone`,
   `admin_set_zone_active`, `admin_save_coupon`, `admin_set_coupon_active`,
   `admin_set_city_active`, `admin_set_setting`, `admin_approve_restaurant`,
   `admin_review_restaurant_application`, `admin_grant_role`, `admin_set_blocked`,
   plus `update_order_status`/`cancel_order` for orders. Clients never `INSERT` or
   `UPDATE` an admin-managed table.
2. Each RPC resolves the caller through `app.require_admin(city)` or
   `app.require_super_admin()` (platform RPCs with no city argument). Both check
   the role row, the city scope and the assurance level. The assurance rule is
   strict: **only an `aal2` token passes**, and the presence of a verified TOTP
   factor does not lift an `aal1` token.
3. Enrolment is not a privileged path. An administrator enrols and verifies
   through GoTrue's own factor endpoints, which only ever touch the caller's own
   factors and cannot write platform data. Until the challenge succeeds the
   session stays `aal1` and every admin RPC answers `42501 MFA_REQUIRED`. There is
   no "first login" exception, no bootstrap bypass and no test-only flag.
4. Each write appends an `audit_log` row with the actor, the city, the entity and a
   before/after payload. The console's audit screen reads that table, not a log file.
5. Feature flags are an allow-list inside `admin_set_setting`; an unknown key is
   rejected instead of silently stored.

## Alternatives considered

| Alternative | Why rejected |
|---|---|
| Direct table writes guarded by RLS policies | Policies would have to encode validation, audit and MFA; RLS cannot raise `MFA_REQUIRED` with a useful message and cannot write an audit row atomically |
| A separate admin API service | A second deployable for one city's console; violates the modular monolith (ADR-0001) and the zero-cost rule (ADR-0012) |
| `service_role` in an edge function | Adds a privileged secret and a second place to audit; the RPC path already runs with definer rights |
| MFA enforced in the UI only | Bypassable by any HTTP client (ADR-0013) |
| Letting an unenrolled admin through | That is a permanent hole, not a first-login convenience: a password-only token would keep write access for as long as the account never enrols. Enrolment is self-service on GoTrue, so nothing needs the exception |

## Consequences

- Positive: one code path per write, validated and audited server-side; the UI's MFA
  screen is a convenience, not the control; pgTAP can assert each refusal code.
- Negative / cost: every new admin capability needs a migration and a pgTAP case
  before the console can use it; the console cannot batch-write without a new RPC.
- Negative / cost: a token minted before the challenge stays `aal1` for its whole
  lifetime, so deleting a factor does not revoke write access before the token
  expires (`jwt_expiry` is one hour). Keep that window short in production.
- Follow-up work: the read side is now gated too — see
  [ADR-0019](./0019-admin-reads-need-aal2.md). The write branches that still answer
  to the role alone (`coverage_zones`, `settings`, `user_platform_roles`,
  `coupons`, `promotions`, `restaurants`, `restaurant_applications`,
  `restaurant_members`) are recorded there as the next hardening item. An
  interactive OSM polygon picker for zone boundaries and a Playwright journey
  against a seeded local stack are still open.

# ADR-0015: Roles live in the database, not in JWT claims

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

JWT claims are cached until token refresh. A revoked restaurant employee would keep
access until expiry, and a role change would require re-issuing tokens.

Roles are rows (`user_platform_roles`, `restaurant_members`) read by `SECURITY
DEFINER` helper functions inside RLS policies, so revocation is immediate.

| Alternative | Why rejected |
|---|---|
| Roles in JWT claims | Stale permissions after revocation |
| Roles in app state | Not enforceable at the database |

- Positive: immediate revocation, single source of truth, auditable.
- Negative: a lookup per policy evaluation (mitigated by indexes and `STABLE`).
- Follow-up: index `restaurant_members(user_id, restaurant_id)` and test revocation in P2.

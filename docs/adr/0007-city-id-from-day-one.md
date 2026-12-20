# ADR-0007: `city_id` from day one, single city at launch

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

The business starts in Kafr El-Sheikh but intends to expand to other cities. Adding
tenancy later means backfilling every operational table and rewriting every query.

Every operational entity carries `city_id`, and admin roles are scoped by city.
At launch, exactly one city row is active.

| Alternative | Why rejected |
|---|---|
| Single-city schema, multi-city later | Painful backfill and risky RLS rewrite |
| Separate database per city | Operational cost and cross-city reporting problems |

- Positive: expansion is data entry, not a migration project.
- Negative: small extra column and join cost everywhere.
- Follow-up: enforce cross-city consistency checks in P1/P2.

# ADR-0008: Money stored as integer piastres

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

Floating point arithmetic produces rounding errors that become disputes in a cash
marketplace, and `numeric` in JSON loses precision across layers.

All money is an integer number of piastres: `bigint` in PostgreSQL, validated
`number` in TypeScript, formatted only at the UI edge.

| Alternative | Why rejected |
|---|---|
| `numeric` / `decimal` | Serialized as strings, easy to misuse in JS |
| Float | Rounding errors in totals and discounts |
| Decimal library everywhere | Runtime cost and complexity for a solved problem |

- Positive: exact arithmetic, simple constraints, easy equality checks.
- Negative: every layer must respect the unit; formatting is mandatory at the edge.
- Follow-up: DB `CHECK` constraints on totals in P1; `formatEGP` in `@kfs/shared`.

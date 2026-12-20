# ADR-0001: Modular monolith, not microservices

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

The platform serves one city at launch with a small team and a free-tier budget.
Operational complexity is the main risk, not scaling.

A single deployable backend with clearly separated logical modules (identity, geo,
catalog, ordering, promo, engagement, platform) gives strong boundaries without
network hops, distributed transactions, or per-service CI.

| Alternative | Why rejected |
|---|---|
| Microservices | Operational cost and failure modes far exceed the value at this scale |
| Serverless-per-endpoint | Splits transactions that must be atomic (order + items + coupon) |
| Monolith without module boundaries | Becomes unstructured; hard to split later |

- Positive: atomic transactions, one migration stream, one RLS surface, cheap to run.
- Negative: a single deploy unit; discipline required to keep module boundaries.
- Follow-up: enforce boundaries by folder and by database schema ownership in P1.

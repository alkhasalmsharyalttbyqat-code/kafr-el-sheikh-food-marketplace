# ADR-0014: Order pricing is computed server-side

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

Prices sent by a client can be edited. In a cash marketplace, a wrong total is a
direct financial loss for the restaurant and a trust loss for the platform.

`place_order` recomputes every line from database prices, validates the coupon, and
ignores any client-supplied total. Totals are constrained by database `CHECK`s.

| Alternative | Why rejected |
|---|---|
| Trust client totals, verify later | Losses occur before verification |
| Recompute in the app and compare | Comparison is still client-controlled |

- Positive: tampering is structurally impossible.
- Negative: extra round trip and function complexity.
- Follow-up: tampering and concurrency tests in P5 (mandatory gate).

# ADR-0013: Row Level Security is the authorization boundary

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

Client-side checks can be bypassed; the API is reachable directly. Authorization
must hold even if the client is fully compromised.

Every exposed table has RLS enabled with explicit policies. Grants are narrowed so
financial tables accept no direct writes; privileged writes go through RPC functions.

| Alternative | Why rejected |
|---|---|
| Authorization in the app only | Bypassable by any HTTP client |
| A single API layer that filters rows | One missed filter leaks data; harder to test |

- Positive: defense in depth, testable per role, holds against direct API calls.
- Negative: policy complexity; performance must be watched.
- Follow-up: pgTAP RLS matrix at 100% coverage from P2.

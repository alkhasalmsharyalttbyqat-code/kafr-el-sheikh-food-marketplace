# ADR-0009: The `service_role` key never reaches a client

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

A `service_role` key bypasses RLS entirely. A single leak exposes every row of every
table, and mobile bundles are trivially inspectable.

Clients use the anon key only. Privileged work happens inside database functions or
Edge Functions that hold the key server-side.

| Alternative | Why rejected |
|---|---|
| `service_role` in the app for convenience | Total compromise on leak |
| Disabling RLS to simplify queries | Removes the authorization boundary |

- Positive: client compromise does not imply data compromise.
- Negative: privileged flows need RPC/Edge Functions.
- Follow-up: `pnpm guard:paid-keys` fails CI on any `service_role` reference outside docs.

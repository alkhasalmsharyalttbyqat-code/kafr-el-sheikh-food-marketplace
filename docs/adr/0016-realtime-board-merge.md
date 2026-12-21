# ADR-0016: The merchant board merges realtime events, it does not trust them

- **Status:** Accepted
- **Date:** 2026-12-23
- **Deciders:** Engineering

## Context

The restaurant dashboard (P6) must show new and changing orders without a manual
refresh. Supabase Realtime delivers `postgres_changes` for `orders`, but the
stream gives no ordering guarantee: a retried event can arrive twice, two updates
can arrive in reverse order, and a dropped connection leaves a gap that the
socket does not replay.

A board that simply applies the last event it receives can move an order backwards
— showing "بانتظار التأكيد" for an order already in the kitchen — and can show a
duplicate or a stale total to the person cooking.

## Decision

1. `orders.updated_at` is the merge clock. A row replaces the one on screen only
   when it is strictly newer, compared at microsecond precision through
   `parseInstant` (Postgres trims trailing zeros, so string comparison is wrong).
2. An event that is older, or identical, is dropped. Identical means same status
   and same total; it costs nothing and covers retries.
3. Two different rows with the same instant are ambiguous: keep what is displayed
   and schedule one server read for that board instead of guessing.
4. A realtime row has no `order_items(count)`; `itemCount: 0` marks it as
   incomplete and also triggers the re-read, while the known count stays visible.
5. On reconnect the first successful subscribe triggers a full re-read. The
   server read is the repair mechanism for the events missed while offline.
6. The connection state is a pure reducer (`reduceConnection`), so every
   transition — including "resync exactly once" — is testable without a socket.

## Alternatives considered

| Alternative | Why rejected |
|---|---|
| Apply every event in arrival order | Moves orders backwards after a retry or a reorder |
| Compare `updated_at` as strings | Trailing-zero trimming breaks the order inside one second |
| Refetch the whole board on every event | Multiplies reads per order by the number of listeners |
| Trust the socket to replay missed events | Realtime does not replay; the gap is silent |
| Poll every few seconds instead | Slower, and still needs the same merge rules |

## Consequences

- Positive: the board can never display an older state than the server's; the
  merge rules are unit-tested and shared by every future order screen.
- Negative / cost: a re-read per reconnect and per incomplete event; a very busy
  shop with a flapping connection reads more than strictly necessary (debounced).
- Follow-up work: reuse `@kfs/orders` merge for the customer order tracking screen
  (P8) and for the admin console (P7); add a server-side `orders_seq` column only
  if ties in practice ever exceed the microsecond resolution.

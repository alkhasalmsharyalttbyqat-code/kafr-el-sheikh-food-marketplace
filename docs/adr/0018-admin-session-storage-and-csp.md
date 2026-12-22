# ADR-0018: The admin session lives in the tab, and CSP is a deployment duty

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Engineering
- **Related:** ADR-0009 (no `service_role` in clients), ADR-0017 (admin writes behind MFA)

## Context

The admin console holds an `aal2` session: a token that can move money-adjacent
rows (zone fees, coupons, order status, blocking accounts). `supabase-js` defaults
to `localStorage`, which keeps the refresh token on disk, shares it with every tab
of the origin, and survives a closed browser. Any script that runs on the origin
can read it, so the storage choice decides how long a stolen token stays useful and
how far it reaches - not whether an XSS can steal it.

The console already gates its screens on `aal2` (`nextMfaStep`), and since
ADR-0017 the database refuses `aal1` writes. Storage is the remaining client-side
variable.

## Decision

1. The console persists its session in **`sessionStorage`**, through an injected
   `storage` option (`adminAuthOptions` in `apps/admin/src/lib/supabase.ts`).
2. We state the limit of that choice plainly: **`sessionStorage` is not an XSS
   defence.** Same-origin script can read it exactly like `localStorage`. What it
   buys is a smaller window and a smaller blast radius:
   - one tab, so no silent sharing with a second tab;
   - gone when the tab closes, so no long-lived refresh token left on a shared
     machine;
   - a reload of the same tab keeps the session, so the console stays usable.
3. The merchant portal keeps the default store. Its session carries no `aal2`
   claim and can only touch one restaurant's own data (ADR-0013).
4. Real XSS resistance is a deployment property, not a client one, and it is **not
   implemented yet**:
   - `buildCspHeader()` exists in `@kfs/shared` and is unit-tested, but no host
     serves the header today. `docs/security-headers.md` is the checklist that must
     pass before the first production deploy.
   - The durable fix for token theft is an `HttpOnly; Secure; SameSite=Strict`
     cookie issued by a backend for frontend. That needs a server process, so it is
     out of scope for the zero-cost launch (ADR-0012) and stays on the roadmap.

## Alternatives considered

| Alternative | Why rejected |
|---|---|
| `localStorage` (the library default) | Long-lived, cross-tab, on disk. Wrong default for an `aal2` token |
| Memory only (`persistSession: false`) | Strongest against token theft, but every refresh of the console forces a full password + TOTP login; operators lose unsaved forms on an accidental reload |
| `HttpOnly` cookie via a backend for frontend | The real answer, but it adds a server and a second deployable, which the zero-cost rule and ADR-0001 exclude for now |
| Encrypting the token in `sessionStorage` | The key would have to live in the same bundle, so it protects against nothing |

## Consequences

- Positive: no `aal2` refresh token left on disk or shared across tabs; the
  behaviour is pinned by a test that asserts the client's storage is
  `sessionStorage` and not `localStorage`.
- Negative / cost: opening the console in a second tab asks for the second factor
  again. That is the intended trade.
- Negative / cost: until the CSP headers are served, an injected script is still
  able to read the tab's token. This is a known, tracked gap, not a solved problem.
- Follow-up work: serve the header set from `docs/security-headers.md` at deploy
  time, add `report-to`/`report-uri` collection, and evaluate a BFF cookie session
  once a paid tier or a server runtime is approved.

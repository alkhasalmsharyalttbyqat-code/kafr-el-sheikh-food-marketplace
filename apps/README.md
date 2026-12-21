# Applications

Application shells are created in their own phases, on top of the P0 foundation:

| App | Stack | Phase | State |
|---|---|---|---|
| `apps/web` | React + Vite + TypeScript (merchant + admin console) | P6 / P7 | merchant dashboard delivered in P6 |
| `apps/mobile` | Expo + React Native + TypeScript (Android first, iOS-compatible) | P8 | not started |

Both consume `@kfs/design-tokens` and `@kfs/shared`. No screen is built before its
phase is authorized.

`apps/web` is the restaurant dashboard: sign in, pick a restaurant, and work the
live order board. Copy `.env.example` to `.env.local` with the local stack's URL
and anon key, then `pnpm --filter @kfs/web dev`.

# Architecture Decision Records

Decisions are recorded here in English (implementation log). The Arabic product
architecture document remains the product reference; this folder is the engineering
decision log.

| ADR | Decision | Status |
|---|---|---|
| [0001](./0001-modular-monolith.md) | Modular monolith, not microservices | Accepted |
| [0002](./0002-supabase-backend.md) | Supabase as the backend platform | Accepted |
| [0003](./0003-pnpm-workspaces-turborepo.md) | pnpm workspaces with Turborepo | Accepted |
| [0004](./0004-expo-react-native-typescript.md) | Expo + React Native + TypeScript for the customer app | Accepted |
| [0005](./0005-react-vite-typescript-console.md) | React + Vite + TypeScript for the web console | Accepted |
| [0006](./0006-arabic-rtl-first.md) | Arabic and RTL first, not as a translation layer | Accepted |
| [0007](./0007-city-id-from-day-one.md) | `city_id` from day one, single city at launch | Accepted |
| [0008](./0008-money-in-piastres.md) | Money stored as integer piastres | Accepted |
| [0009](./0009-no-service-role-in-clients.md) | The `service_role` key never reaches a client | Accepted |
| [0010](./0010-cash-on-delivery-only.md) | Cash on delivery only at launch | Accepted |
| [0011](./0011-delivery-is-restaurant-responsibility.md) | Delivery is the restaurant's responsibility | Accepted |
| [0012](./0012-zero-cost-at-launch.md) | Zero-cost at launch | Accepted |
| [0013](./0013-rls-as-authorization-boundary.md) | Row Level Security is the authorization boundary | Accepted |
| [0014](./0014-server-side-order-pricing.md) | Order pricing is computed server-side | Accepted |
| [0015](./0015-roles-in-database-not-jwt.md) | Roles live in the database, not in JWT claims | Accepted |
| [0016](./0016-realtime-board-merge.md) | The merchant board merges realtime events | Accepted |
| [0017](./0017-admin-writes-are-rpcs-behind-mfa.md) | Admin writes are RPCs behind an MFA gate | Accepted |
| [0018](./0018-admin-session-storage-and-csp.md) | The admin session lives in the tab, and CSP is a deployment duty | Accepted |
| [0019](./0019-admin-reads-need-aal2.md) | Administrative reads need the second factor too | Accepted |
| [0020](./0020-administrative-writes-need-rpcs.md) | Administrative writes go through RPCs, and the grants say so | Accepted |
| [0021](./0021-customer-location-directory.md) | The customer's location is a server-owned directory, not build-time config | Accepted |

## Adding a decision

1. Copy `template.md` to `NNNN-short-title.md`.
2. Fill Context, Decision, Alternatives, Consequences.
3. Add the row to the table above.
4. Reference the ADR from the code or docs that depend on it.

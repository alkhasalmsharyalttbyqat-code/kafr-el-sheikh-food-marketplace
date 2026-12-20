# KFS Market — سوق كفر الشيخ

Arabic-first food marketplace and delivery platform for Kafr El-Sheikh, Egypt.

> **Status:** Phase P0 (foundation) complete. No application screens yet — those start
> in P6/P7/P8 per the architecture roadmap. No paid service is used.

## What this repository is

A pnpm + Turborepo monorepo. At P0 it contains the shared foundation only:

```
apps/                     Application shells (created in P6/P7/P8)
packages/
  design-tokens/          Single source of truth for colors, type, spacing, motion
  shared/                 Money, order state machine, validation, env guard, i18n (ar)
  eslint-config/          Shared flat ESLint config
  tsconfig/               Shared TypeScript presets
supabase/                 Local Supabase config, migrations, pgTAP tests
scripts/                  Repository guards (zero-cost / secret guard)
docs/                     ADRs, secrets policy
.github/                  CI, security scanning, Dependabot, CODEOWNERS
```

## Requirements

- Node.js >= 20.11 (`.nvmrc` pins 22)
- pnpm >= 9 (`corepack enable`)

## Quick start

```bash
corepack enable
pnpm install
pnpm tokens:build     # generates packages/design-tokens/dist
pnpm verify           # guard + format + lint + typecheck + test + build
```

## Scripts

| Script | Purpose |
|---|---|
| `pnpm build` | Build all packages (Turbo) |
| `pnpm typecheck` | Strict TypeScript check |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm lint` | ESLint (flat config) |
| `pnpm format:check` | Prettier check |
| `pnpm guard:paid-keys` | Blocks paid-provider keys and `service_role` leaks |
| `pnpm verify` | Everything CI runs |

## Architecture decisions already fixed

- Expo + React Native + TypeScript (customer app), React + Vite + TypeScript (console)
- Supabase (PostgreSQL, Auth, RLS, Realtime, Storage, Edge Functions)
- Modular monolith, no microservices
- Arabic + RTL first; money in piastres; `city_id` from day one
- Email + password auth; SMS deferred and disabled by default
- Cash on delivery; delivery is the restaurant's responsibility
- Zero-cost: no paid service, no domain purchase, no store fees

See `docs/adr/` for the full decision log.

## Zero-cost policy

`pnpm guard:paid-keys` fails the build when a paid provider credential, a
`service_role` key, or a paid-provider environment variable appears in the
repository. Free-tier limits are documented as estimates and must be verified
before relying on them; they are not unlimited and not guaranteed.

## License

Proprietary. See `LICENSE`.

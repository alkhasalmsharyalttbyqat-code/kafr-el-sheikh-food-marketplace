# AGENTS.md

Repository memory for future sessions. Keep it short and factual.

## Commands

- `pnpm verify` — guard + format + lint + typecheck + unit tests + build (must be green before a commit)
- `pnpm db:reset && pnpm db:test` — re-apply migrations and run the pgTAP suite (needs Docker)
- `pnpm db:types` — regenerate `packages/db-types` after any schema change; CI diffs it

## Layout

- `apps/` — customer (Expo RN), restaurant and admin consoles (React + Vite); empty until P6–P8
- `packages/shared` — money (piastres), order state machine, validation, Arabic i18n
- `packages/design-tokens` — `tokens.json` → CSS variables + typed RN theme
- `packages/db-types` — generated `Database` types (do not edit by hand)
- `supabase/migrations` — forward-only SQL; `supabase/tests` — pgTAP

## Rules that are easy to break

- Never edit an applied migration; add a new one.
- Supabase CLI is pinned to `2.122.1`: 3.x rejects `[inbucket]` in `config.toml`.
- Money columns are immutable after insert (trigger `tg_orders_immutable_money`).
- Append-only tables reject UPDATE/DELETE by trigger; tests rely on this.
- RLS is enabled with no policies until P2. Do not add policies outside P2 scope.
- The secret guard skips `.temp`, `dist`, `coverage`, `.turbo` and `docs`; do not add
  real credentials anywhere.
- Branch flow: `feat/pN-*` branches, no direct pushes to `main`, no force-push.

## Environment quirks

- The sandbox may lose `~/.local/bin/pnpm` between sessions; recreate with
  `printf '#!/bin/sh\nexec corepack pnpm "$@"\n' > ~/.local/bin/pnpm && chmod +x ~/.local/bin/pnpm`.
- Docker needs `sudo dockerd` started manually and `sudo chmod 666 /var/run/docker.sock`.

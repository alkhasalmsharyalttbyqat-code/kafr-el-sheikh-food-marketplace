# Contributing

## Before you start

- Read the architecture document (v2.1) and the ADRs in `docs/adr`.
- Work only inside the authorized phase. P0 covers foundation only.
- Never add a paid dependency, service, or key.

## Branching and commits

- Branch: `feat/<scope>`, `fix/<scope>`, `chore/<scope>`, `docs/<scope>`.
- Commits follow Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`.
- Keep commits small and reviewable. Never force-push shared branches.
- Never commit directly to `main`.

## Definition of done

A change is done only when all of these are true:

1. It works (not a stub, not a placeholder screen).
2. It is protected (RLS/permissions/validation where relevant).
3. It is tested (unit, and RLS tests when data access changes).
4. It is documented (README/ADR when a decision changed).
5. It is RTL-correct and accessible when it touches UI.
6. `pnpm verify` passes.

## Local workflow

```bash
corepack enable
pnpm install
pnpm tokens:build
pnpm verify
```

Database work needs Docker: `pnpm db:start`, then `pnpm db:reset` and `pnpm db:test`.

## Code conventions

- TypeScript strict mode. No `any` without a written reason.
- Money is integer piastres (`bigint` in DB, `number` in TS with validation).
- All user-facing strings come from the i18n dictionary, never inline.
- Colors, spacing, and radii come from `@kfs/design-tokens`, never hardcoded.
- Use `start`/`end` logical properties, never `left`/`right`.

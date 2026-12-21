# ADR-0003: pnpm workspaces with Turborepo

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

Multiple apps and shared packages must share types, tokens, and tooling without
copy-paste, while keeping installs fast and reproducible on CI.

pnpm gives strict dependency isolation and a content-addressed store; Turborepo
gives task orchestration and caching with a minimal configuration.

| Alternative | Why rejected |
|---|---|
| npm/yarn workspaces | Weaker isolation, slower installs, no built-in task graph |
| Nx | Powerful but heavier; more concepts than this team needs |
| Separate repositories | Type and token drift between apps |

- Positive: one lockfile, shared configs, cached builds.
- Negative: contributors must use pnpm; `corepack enable` required.
- Follow-up: keep `pnpm-lock.yaml` committed and CI on `--frozen-lockfile`.

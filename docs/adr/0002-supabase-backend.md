# ADR-0002: Supabase as the backend platform

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

The product needs PostgreSQL, authentication, row-level authorization, realtime,
file storage, and serverless functions, at zero cost during launch.

Supabase provides all of them on a free tier with a standard PostgreSQL database,
so the schema stays portable and the lock-in is limited to the surrounding services.

| Alternative | Why rejected |
|---|---|
| Self-hosted Postgres + custom auth | Real hosting cost and significant security surface to build |
| Firebase | No SQL, weaker relational integrity for money and orders |
| Custom Node API + managed Postgres | Adds a deploy target and cost without removing the database |

- Positive: RLS as the authorization boundary, Realtime for order status, one vendor.
- Negative: free-tier limits (egress, storage, project pausing) and vendor coupling.
- Follow-up: keep migrations in-repo, keep SQL standard, monitor usage weekly (P10).

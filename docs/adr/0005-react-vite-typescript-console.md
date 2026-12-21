# ADR-0005: React + Vite + TypeScript for the web console

- **Status:** Accepted (owner-approved)
- **Date:** 2026-12-20
- **Deciders:** Project owner

## Context

Merchant and admin users need a fast internal console with a small bundle, cheap
static hosting, and the same design language as the mobile app.

A single React + Vite SPA serves both roles behind role guards (see ADR-0016),
deployed as static files on a free host.

| Alternative | Why rejected |
|---|---|
| Next.js | SSR is only needed for public restaurant pages (P9), not the console |
| Two separate apps | Duplicated shell, auth, and design work |
| Server-rendered admin framework | Extra runtime and cost for an internal tool |

- Positive: tiny static deploy, fast HMR, shared tokens and types.
- Negative: no SSR; public SEO pages need a separate strategy in P9.
- Follow-up: add public pages as a prerendered entry or separate app in P9.

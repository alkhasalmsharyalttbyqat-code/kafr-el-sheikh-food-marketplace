# Security Policy

## Reporting a vulnerability

Do not open a public issue for security problems.

Report privately to the repository owner with:

- A short description and the affected area (database, auth, mobile, web, CI).
- Reproduction steps or a proof of concept.
- Impact assessment (data exposure, privilege escalation, money manipulation).

You will receive an acknowledgement, a triage decision, and a fix timeline.

## Non-negotiable rules for this project

1. Row Level Security is the authorization boundary. Every exposed table has RLS.
2. The `service_role` key never leaves the server. Client apps use the anon key only.
3. Money is computed server-side. Client-supplied totals are ignored.
4. No secrets in the repository. `pnpm guard:paid-keys` enforces this in CI.
5. No paid service is activated without explicit owner approval.
6. Customer location is shared only for an active order, with consent, and stops
   on completion or cancellation.

## Supported versions

The project is pre-release. Only the latest commit on `main` is supported.

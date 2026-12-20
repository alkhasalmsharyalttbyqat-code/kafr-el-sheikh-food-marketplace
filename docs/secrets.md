# Secrets policy

## Where secrets live

| Secret | Storage | Never |
|---|---|---|
| `SUPABASE_ACCESS_TOKEN` | GitHub Actions secret / local `.env` | in source, in clients |
| `SUPABASE_DB_PASSWORD` | GitHub Actions secret / local `.env` | in source |
| Anon key | `.env.example` placeholder only, real value in local `.env` | committed |
| `service_role` key | server-side only (Edge Functions) | any client bundle |

## Rules

1. `.env` is git-ignored; `.env.example` holds placeholders only.
2. Client apps receive only `*_PUBLIC_*` / `VITE_*` variables and the anon key.
3. `scripts/guard-paid-keys.mjs` runs in CI and fails on:
   - known paid-provider key formats,
   - paid-provider environment variable names,
   - `service_role` references outside `docs/`,
   - any JWT whose payload role is `service_role`.
4. Rotate immediately if a secret is exposed; assume it is compromised.
5. No paid provider may be enabled without explicit owner approval.

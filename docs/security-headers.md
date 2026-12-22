# Security headers: the deploy checklist

`buildCspHeader()` in `@kfs/shared` produces the policy, but nothing serves it yet.
These headers are the deployment contract for both web surfaces (`apps/web`,
`apps/admin`). Until every row below is true in the hosting configuration, the
console's `aal2` token is only as safe as the browser tab it sits in (ADR-0018).

## Required headers

| Header | Value | Why |
|---|---|---|
| `Content-Security-Policy` | output of `buildCspHeader({ supabaseUrl, upgradeInsecureRequests: true })` | `script-src 'self'` is the control that stops injected script from reading the session |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | no plaintext downgrade, no cookie/token over http |
| `X-Content-Type-Options` | `nosniff` | no MIME sniffing of uploaded assets |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | order links do not leak to third parties |
| `Permissions-Policy` | `geolocation=(), camera=(), microphone=()` | the console needs none of them |
| `X-Frame-Options` | `DENY` | legacy twin of `frame-ancestors 'none'` |
| `Cache-Control` | `no-store` on `index.html` | a stale shell must not pin an old build |

## How to serve them

- **Cloudflare Pages**: `_headers` file at the root of the built app.
- **Netlify**: `_headers` or `netlify.toml` `[[headers]]`.
- **Vercel**: `vercel.json` → `headers` array.
- **Any static host**: serve the same values from the CDN config; do not rely on a
  `<meta http-equiv>` tag, because `frame-ancestors` and `report-uri` are ignored there.

## Verification

1. `curl -sI https://<host>/ | grep -iE 'content-security-policy|strict-transport|nosniff'`
   returns every header.
2. Open DevTools → Network → the document response shows no CSP violations.
3. Run the app with `report-uri` pointed at a collector for one week and confirm
   the only reports are expected ones.

## Known gaps

- No collector is wired for `report-uri`; add one before enabling enforcement in
  production if the console loads any third-party asset later.
- The `HttpOnly` cookie session (backend for frontend) that would make token theft
  useless is not implemented; it needs a server runtime (ADR-0018).

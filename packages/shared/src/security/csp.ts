export const CSP_HEADER_NAME = 'Content-Security-Policy';

export interface CspOptions {
  /** Supabase project URL; its https/wss origins are added to connect-src. */
  readonly supabaseUrl?: string;
  /** Extra origins allowed to be contacted (e.g. a self-hosted API). */
  readonly connectOrigins?: readonly string[];
  /** Report endpoint for CSP violations (optional, free). */
  readonly reportUri?: string;
  /** Force https on mixed content; keep off for local development. */
  readonly upgradeInsecureRequests?: boolean;
}

function originOf(url: string | undefined): string | null {
  if (url === undefined || url === '') {
    return null;
  }
  try {
    const parsed = new URL(url);
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Strict, dependency-free CSP for the web surfaces (admin console and
 * restaurant portal). `script-src 'self'` is what keeps injected script out of
 * the page; the session lives in sessionStorage, which CSP does not govern, so
 * this header is a mitigation and not a substitute for it (ADR-0018).
 */
export function buildCspHeader(options: CspOptions = {}): string {
  const connect = new Set<string>(["'self'"]);
  const apiOrigin = originOf(options.supabaseUrl);
  if (apiOrigin !== null) {
    connect.add(apiOrigin);
    connect.add(apiOrigin.replace(/^http/, 'ws'));
  }
  for (const origin of options.connectOrigins ?? []) {
    if (origin !== '') {
      connect.add(origin);
    }
  }

  const directives: string[] = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${[...connect].join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ];

  if (options.upgradeInsecureRequests === true) {
    directives.push('upgrade-insecure-requests');
  }
  if (options.reportUri !== undefined && options.reportUri !== '') {
    directives.push(`report-uri ${options.reportUri}`);
  }

  return directives.join('; ');
}

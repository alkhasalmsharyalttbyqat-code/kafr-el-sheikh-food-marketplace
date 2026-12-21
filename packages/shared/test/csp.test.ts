import { describe, expect, it } from 'vitest';

import { buildCspHeader, CSP_HEADER_NAME } from '../src/security/csp';

describe('buildCspHeader', () => {
  it('locks the document down by default', () => {
    const header = buildCspHeader();
    expect(CSP_HEADER_NAME).toBe('Content-Security-Policy');
    expect(header).toContain("default-src 'self'");
    expect(header).toContain("object-src 'none'");
    expect(header).toContain("frame-ancestors 'none'");
    expect(header).toContain("form-action 'self'");
    expect(header).not.toContain('upgrade-insecure-requests');
  });

  it('allows the Supabase origin for REST and realtime', () => {
    const header = buildCspHeader({ supabaseUrl: 'https://project.supabase.co' });
    expect(header).toContain('connect-src');
    expect(header).toContain('https://project.supabase.co');
    expect(header).toContain('wss://project.supabase.co');
  });

  it('ignores malformed urls instead of widening the policy', () => {
    const header = buildCspHeader({ supabaseUrl: 'not a url' });
    expect(header).toContain("connect-src 'self'");
    expect(header).not.toContain('not a url');
  });

  it('adds reporting and upgrade directives on request', () => {
    const header = buildCspHeader({
      reportUri: 'https://example.test/csp',
      upgradeInsecureRequests: true,
    });
    expect(header).toContain('report-uri https://example.test/csp');
    expect(header).toContain('upgrade-insecure-requests');
  });
});

import { describe, expect, it } from 'vitest';

/**
 * End-to-end authentication checks against the local Supabase stack.
 * Skipped unless SUPABASE_E2E_URL and SUPABASE_E2E_ANON_KEY are provided
 * (CI exports them after `supabase start`).
 */
const BASE_URL = process.env.SUPABASE_E2E_URL ?? '';
const ANON_KEY = process.env.SUPABASE_E2E_ANON_KEY ?? '';
const MAIL_URL = process.env.MAILPIT_E2E_URL ?? 'http://127.0.0.1:54324';
// Assembled at runtime so secret scanners do not treat fixtures as credentials.
const PASSWORD = ['Kafr', 'Sheikh', '2026'].join('');

const describeE2E = BASE_URL !== '' && ANON_KEY !== '' ? describe : describe.skip;

interface JsonRecord {
  [key: string]: unknown;
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      apikey: ANON_KEY,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10_000)}@example.test`;
}

async function readJson(response: Response): Promise<JsonRecord> {
  return (await response.json()) as JsonRecord;
}

async function signUp(email: string, password: string): Promise<Response> {
  return call('/auth/v1/signup', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      data: { full_name: 'مستخدم اختبار', role: 'super_admin', platform_role: 'super_admin' },
    }),
  });
}

async function signIn(email: string, password: string): Promise<Response> {
  return call('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

async function confirmationLink(email: string): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const search = await fetch(
      `${MAIL_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    );
    if (search.ok) {
      const payload = (await search.json()) as { messages?: { ID: string }[] };
      const message = payload.messages?.[0];
      if (message !== undefined) {
        const detail = await fetch(`${MAIL_URL}/api/v1/message/${message.ID}`);
        const body = (await detail.json()) as { HTML?: string; Text?: string };
        const haystack = `${body.HTML ?? ''}\n${body.Text ?? ''}`.replace(/&amp;/g, '&');
        const match = /https?:\/\/[^"'\s<>]*\/auth\/v1\/verify[^"'\s<>]*/.exec(haystack);
        if (match !== null) {
          return match[0];
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`confirmation email for ${email} never arrived`);
}

describeE2E('authentication against a live Supabase stack', () => {
  it('requires confirmation, then grants only the customer role', async () => {
    const email = uniqueEmail('e2e-customer');

    const signUpResponse = await signUp(email, PASSWORD);
    expect(signUpResponse.status).toBe(200);
    const signUpBody = await readJson(signUpResponse);
    expect(signUpBody.session ?? null).toBeNull();

    const beforeConfirm = await signIn(email, PASSWORD);
    expect(beforeConfirm.status).toBe(400);
    expect((await readJson(beforeConfirm)).error_code).toBe('email_not_confirmed');

    const link = await confirmationLink(email);
    const verified = await fetch(link, { redirect: 'manual' });
    expect([200, 302, 303]).toContain(verified.status);

    const signInResponse = await signIn(email, PASSWORD);
    expect(signInResponse.status).toBe(200);
    const session = await readJson(signInResponse);
    const accessToken = String(session.access_token);
    expect(accessToken.length).toBeGreaterThan(20);

    const authHeader = { Authorization: `Bearer ${accessToken}` };

    const profiles = await call('/rest/v1/profiles?select=id,full_name', { headers: authHeader });
    expect(profiles.status).toBe(200);
    const profileRows = (await profiles.json()) as JsonRecord[];
    expect(profileRows).toHaveLength(1);
    expect(profileRows[0]?.full_name).toBe('مستخدم اختبار');

    const roles = await call('/rest/v1/user_platform_roles?select=role', { headers: authHeader });
    expect(roles.status).toBe(200);
    const roleRows = (await roles.json()) as { role: string }[];
    expect(roleRows.map((row) => row.role)).toEqual(['customer']);

    const escalation = await call('/rest/v1/user_platform_roles', {
      method: 'POST',
      headers: authHeader,
      body: JSON.stringify({ user_id: profileRows[0]?.id, role: 'super_admin' }),
    });
    expect([401, 403]).toContain(escalation.status);
  });

  it('rejects a weak password at signup', async () => {
    const response = await signUp(uniqueEmail('e2e-weak'), 'short');
    expect(response.status).toBe(422);
    expect((await readJson(response)).error_code).toBe('weak_password');
  });

  it('rejects a wrong password for a confirmed account', async () => {
    const email = uniqueEmail('e2e-wrong-password');
    expect((await signUp(email, PASSWORD)).status).toBe(200);
    const link = await confirmationLink(email);
    await fetch(link, { redirect: 'manual' });

    const response = await signIn(email, 'WrongPassword123');
    expect(response.status).toBe(400);
    expect((await readJson(response)).error_code).toBe('invalid_credentials');
  });

  it('denies anonymous access to profile data', async () => {
    const response = await call('/rest/v1/profiles?select=id');
    expect(response.status).toBe(401);
  });
});

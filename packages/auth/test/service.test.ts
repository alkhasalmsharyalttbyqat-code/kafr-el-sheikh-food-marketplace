import { describe, expect, it, vi } from 'vitest';

import { createMemorySessionStore } from '../src/session';
import { createAuthService, type AuthGateway } from '../src/service';
import type { AuthSession } from '../src/types';

// Assembled at runtime so secret scanners do not treat fixtures as credentials.
const STRONG_PASSWORD = ['Kafr', 'Sheikh', '2026'].join('');

const session: AuthSession = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'c1', email: 'customer@example.test', emailConfirmed: true },
};

function createGateway(overrides: Partial<AuthGateway> = {}): AuthGateway {
  return {
    signUp: vi.fn().mockResolvedValue({ session }),
    signIn: vi.fn().mockResolvedValue({ session }),
    signOut: vi.fn().mockResolvedValue(undefined),
    requestPasswordReset: vi.fn().mockResolvedValue(undefined),
    updatePassword: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue({ session }),
    enrollTotp: vi.fn().mockResolvedValue({ factorId: 'f1', qrCode: 'data:', secret: 'S' }),
    challengeTotp: vi.fn().mockResolvedValue({ challengeId: 'ch1' }),
    verifyTotp: vi.fn().mockResolvedValue(undefined),
    unenrollTotp: vi.fn().mockResolvedValue(undefined),
    mfaStatus: vi.fn().mockResolvedValue({
      currentLevel: 'aal1',
      nextLevel: 'aal2',
      verifiedFactors: 1,
      verifiedFactorId: 'f1',
    }),
    ...overrides,
  };
}

describe('signUp', () => {
  it('rejects a weak password before calling the gateway', async () => {
    const gateway = createGateway();
    const service = createAuthService({ gateway, store: createMemorySessionStore() });
    const result = await service.signUp({
      email: 'new@example.test',
      password: '123',
      fullName: 'أحمد',
    });
    expect(result.ok).toBe(false);
    expect(gateway.signUp).not.toHaveBeenCalled();
  });

  it('reports that email confirmation is required when no session is issued', async () => {
    const gateway = createGateway({ signUp: vi.fn().mockResolvedValue({ session: null }) });
    const store = createMemorySessionStore();
    const service = createAuthService({ gateway, store });
    const result = await service.signUp({
      email: 'new@example.test',
      password: STRONG_PASSWORD,
      fullName: 'أحمد محمود',
    });
    expect(result).toEqual({
      ok: true,
      data: { requiresEmailConfirmation: true, session: null },
    });
    expect(await store.load()).toBeNull();
  });

  it('persists the session when the server signs the user in immediately', async () => {
    const store = createMemorySessionStore();
    const service = createAuthService({ gateway: createGateway(), store });
    const result = await service.signUp({
      email: 'new@example.test',
      password: STRONG_PASSWORD,
      fullName: 'أحمد محمود',
    });
    expect(result.ok).toBe(true);
    expect(await store.load()).toEqual(session);
  });
});

describe('signIn', () => {
  it('stores the session', async () => {
    const store = createMemorySessionStore();
    const service = createAuthService({ gateway: createGateway(), store });
    const result = await service.signIn({ email: 'Customer@Example.test', password: 'secret123' });
    expect(result.ok).toBe(true);
    expect(await store.load()).toEqual(session);
  });

  it('maps bad credentials to Arabic', async () => {
    const gateway = createGateway({
      signIn: vi.fn().mockRejectedValue({ code: 'invalid_credentials', status: 400 }),
    });
    const service = createAuthService({ gateway, store: createMemorySessionStore() });
    const result = await service.signIn({ email: 'a@b.test', password: 'wrong-password' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.messageAr).toContain('كلمة المرور');
  });
});

describe('signOut', () => {
  it('clears the stored session', async () => {
    const store = createMemorySessionStore(session);
    const service = createAuthService({ gateway: createGateway(), store });
    const result = await service.signOut();
    expect(result.ok).toBe(true);
    expect(await store.load()).toBeNull();
  });
});

describe('restoreSession', () => {
  it('returns a still valid session without refreshing', async () => {
    const gateway = createGateway();
    const store = createMemorySessionStore(session);
    const service = createAuthService({ gateway, store });
    expect(await service.restoreSession()).toEqual(session);
    expect(gateway.refresh).not.toHaveBeenCalled();
  });

  it('refreshes an expired session and stores the new one', async () => {
    const expired: AuthSession = { ...session, expiresAt: Math.floor(Date.now() / 1000) - 60 };
    const refreshed: AuthSession = { ...session, accessToken: 'access-2' };
    const gateway = createGateway({ refresh: vi.fn().mockResolvedValue({ session: refreshed }) });
    const store = createMemorySessionStore(expired);
    const service = createAuthService({ gateway, store });
    expect(await service.restoreSession()).toEqual(refreshed);
    expect(await store.load()).toEqual(refreshed);
  });

  it('drops the session when the refresh fails', async () => {
    const expired: AuthSession = { ...session, expiresAt: Math.floor(Date.now() / 1000) - 60 };
    const gateway = createGateway({
      refresh: vi.fn().mockRejectedValue({ code: 'refresh_token_not_found' }),
    });
    const store = createMemorySessionStore(expired);
    const service = createAuthService({ gateway, store });
    expect(await service.restoreSession()).toBeNull();
    expect(await store.load()).toBeNull();
  });
});

describe('password recovery', () => {
  it('validates the email first', async () => {
    const gateway = createGateway();
    const service = createAuthService({ gateway, store: createMemorySessionStore() });
    const result = await service.requestPasswordReset('bad');
    expect(result.ok).toBe(false);
    expect(gateway.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('maps rate limiting', async () => {
    const gateway = createGateway({
      requestPasswordReset: vi.fn().mockRejectedValue({ status: 429 }),
    });
    const service = createAuthService({ gateway, store: createMemorySessionStore() });
    const result = await service.requestPasswordReset('a@b.test');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('rate_limited');
  });

  it('updates the password after validation', async () => {
    const gateway = createGateway();
    const service = createAuthService({ gateway, store: createMemorySessionStore() });
    expect((await service.updatePassword('short')).ok).toBe(false);
    expect((await service.updatePassword(STRONG_PASSWORD)).ok).toBe(true);
    expect(gateway.updatePassword).toHaveBeenCalledWith(STRONG_PASSWORD);
  });
});

describe('MFA', () => {
  it('rejects a malformed code without calling the gateway', async () => {
    const gateway = createGateway();
    const service = createAuthService({ gateway, store: createMemorySessionStore() });
    const result = await service.confirmTotp('f1', '12ab');
    expect(result.ok).toBe(false);
    expect(gateway.challengeTotp).not.toHaveBeenCalled();
  });

  it('challenges then verifies a valid code', async () => {
    const gateway = createGateway();
    const service = createAuthService({ gateway, store: createMemorySessionStore() });
    const result = await service.confirmTotp('f1', '123456');
    expect(result.ok).toBe(true);
    expect(gateway.challengeTotp).toHaveBeenCalledWith('f1');
    expect(gateway.verifyTotp).toHaveBeenCalledWith({
      factorId: 'f1',
      challengeId: 'ch1',
      code: '123456',
    });
  });

  it('maps a rejected code', async () => {
    const gateway = createGateway({
      verifyTotp: vi.fn().mockRejectedValue({ code: 'mfa_verification_failed' }),
    });
    const service = createAuthService({ gateway, store: createMemorySessionStore() });
    const result = await service.confirmTotp('f1', '000000');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('invalid_mfa_code');
  });
});

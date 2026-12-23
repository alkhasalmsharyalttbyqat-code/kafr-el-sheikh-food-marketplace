import type { AuthGateway, GatewaySession, GatewaySignUpResult } from '../service';
import type { AuthSession, AuthUser, TotpEnrollment } from '../types';

/**
 * Structural subset of the Supabase JS client that this package relies on.
 * Declaring it here keeps `@kfs/auth` free of runtime dependencies, which
 * matters for weak devices.
 */
export interface RawAuthUser {
  readonly id: string;
  readonly email?: string | null;
  readonly email_confirmed_at?: string | null;
  readonly confirmed_at?: string | null;
}

export interface RawSession {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly expires_at?: number | null;
  readonly user: RawAuthUser;
}

export interface RawAuthError {
  readonly message?: string;
  readonly code?: string;
  readonly status?: number;
}

export interface RawResult<T> {
  readonly data: T;
  readonly error: RawAuthError | null;
}

export interface SupabaseAuthLike {
  readonly auth: {
    signUp(credentials: {
      email: string;
      password: string;
      options?: { data?: Record<string, unknown>; emailRedirectTo?: string };
    }): Promise<RawResult<{ user: RawAuthUser | null; session: RawSession | null }>>;
    signInWithPassword(credentials: {
      email: string;
      password: string;
    }): Promise<RawResult<{ user: RawAuthUser | null; session: RawSession | null }>>;
    signOut(): Promise<RawResult<unknown>>;
    resetPasswordForEmail(
      email: string,
      options?: { redirectTo?: string },
    ): Promise<RawResult<unknown>>;
    updateUser(attributes: { password?: string }): Promise<RawResult<{ user: RawAuthUser | null }>>;
    refreshSession(credentials: {
      refresh_token: string;
    }): Promise<RawResult<{ user: RawAuthUser | null; session: RawSession | null }>>;
    mfa: {
      enroll(params: {
        factorType: 'totp';
      }): Promise<RawResult<{ id: string; totp: { qr_code: string; secret: string } }>>;
      challenge(params: { factorId: string }): Promise<RawResult<{ id: string }>>;
      verify(params: {
        factorId: string;
        challengeId: string;
        code: string;
      }): Promise<RawResult<unknown>>;
      unenroll(params: { factorId: string }): Promise<RawResult<unknown>>;
      listFactors(): Promise<
        RawResult<{ all: readonly { id: string; factor_type: string; status: string }[] }>
      >;
      getAuthenticatorAssuranceLevel(): Promise<
        RawResult<{ currentLevel: string | null; nextLevel: string | null }>
      >;
    };
  };
}

function toUser(user: RawAuthUser): AuthUser {
  return {
    id: user.id,
    email: user.email ?? null,
    emailConfirmed: Boolean(user.email_confirmed_at ?? user.confirmed_at),
  };
}

function toSession(session: RawSession): AuthSession {
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
    user: toUser(session.user),
  };
}

function unwrap<T>(result: RawResult<T>): T {
  if (result.error !== null) {
    throw result.error;
  }
  return result.data;
}

export function createSupabaseAuthGateway(client: SupabaseAuthLike): AuthGateway {
  return {
    async signUp(input) {
      const data = unwrap(
        await client.auth.signUp({
          email: input.email,
          password: input.password,
          options: {
            data: { full_name: input.fullName },
            emailRedirectTo: input.emailRedirectTo,
          },
        }),
      );
      const result: GatewaySignUpResult = {
        session: data.session === null ? null : toSession(data.session),
      };
      return result;
    },

    async signIn(input) {
      const data = unwrap(
        await client.auth.signInWithPassword({ email: input.email, password: input.password }),
      );
      if (data.session === null) {
        throw { code: 'invalid_credentials', status: 400 };
      }
      const result: GatewaySession = { session: toSession(data.session) };
      return result;
    },

    async signOut() {
      unwrap(await client.auth.signOut());
    },

    async requestPasswordReset(email, redirectTo) {
      unwrap(await client.auth.resetPasswordForEmail(email, { redirectTo }));
    },

    async updatePassword(password) {
      unwrap(await client.auth.updateUser({ password }));
    },

    async refresh(refreshToken) {
      const data = unwrap(await client.auth.refreshSession({ refresh_token: refreshToken }));
      if (data.session === null) {
        throw { code: 'session_expired', status: 401 };
      }
      const result: GatewaySession = { session: toSession(data.session) };
      return result;
    },

    async enrollTotp(): Promise<TotpEnrollment> {
      const data = unwrap(await client.auth.mfa.enroll({ factorType: 'totp' }));
      return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
    },

    async challengeTotp(factorId) {
      const data = unwrap(await client.auth.mfa.challenge({ factorId }));
      return { challengeId: data.id };
    },

    async verifyTotp(input) {
      unwrap(await client.auth.mfa.verify(input));
    },

    async unenrollTotp(factorId) {
      unwrap(await client.auth.mfa.unenroll({ factorId }));
    },

    async mfaStatus() {
      const factors = unwrap(await client.auth.mfa.listFactors());
      const levels = unwrap(await client.auth.mfa.getAuthenticatorAssuranceLevel());
      const verified = factors.all.filter((factor) => factor.status === 'verified');
      const first = verified[0];
      return {
        currentLevel:
          levels.currentLevel === 'aal2' ? 'aal2' : levels.currentLevel === 'aal1' ? 'aal1' : null,
        nextLevel:
          levels.nextLevel === 'aal2' ? 'aal2' : levels.nextLevel === 'aal1' ? 'aal1' : null,
        verifiedFactors: verified.length,
        verifiedFactorId: first === undefined ? null : first.id,
      };
    },
  };
}

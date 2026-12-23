import { authFailure, mapGatewayError } from './errors';
import { isSessionValid, type SessionStore } from './session';
import type {
  AuthResult,
  AuthSession,
  MfaStatus,
  SignInInput,
  SignUpInput,
  TotpEnrollment,
} from './types';
import { validateEmail, validateFullName, validatePassword } from './validation';

export interface GatewaySession {
  readonly session: AuthSession;
}

export interface GatewaySignUpResult {
  readonly session: AuthSession | null;
}

export interface AuthGateway {
  signUp(input: {
    email: string;
    password: string;
    fullName: string;
    emailRedirectTo?: string;
  }): Promise<GatewaySignUpResult>;
  signIn(input: SignInInput): Promise<GatewaySession>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string, redirectTo?: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  refresh(refreshToken: string): Promise<GatewaySession>;
  enrollTotp(): Promise<TotpEnrollment>;
  challengeTotp(factorId: string): Promise<{ challengeId: string }>;
  verifyTotp(input: { factorId: string; challengeId: string; code: string }): Promise<void>;
  unenrollTotp(factorId: string): Promise<void>;
  mfaStatus(): Promise<MfaStatus>;
}

export interface AuthServiceOptions {
  readonly gateway: AuthGateway;
  readonly store: SessionStore;
  readonly now?: () => number;
}

export interface SignUpOutcome {
  readonly requiresEmailConfirmation: boolean;
  readonly session: AuthSession | null;
}

export interface AuthService {
  signUp(input: SignUpInput): Promise<AuthResult<SignUpOutcome>>;
  signIn(input: SignInInput): Promise<AuthResult<AuthSession>>;
  signOut(): Promise<AuthResult<null>>;
  requestPasswordReset(email: string, redirectTo?: string): Promise<AuthResult<null>>;
  updatePassword(password: string): Promise<AuthResult<null>>;
  restoreSession(): Promise<AuthSession | null>;
  getValidSession(): Promise<AuthSession | null>;
  enrollTotp(): Promise<AuthResult<TotpEnrollment>>;
  confirmTotp(factorId: string, code: string): Promise<AuthResult<null>>;
  mfaStatus(): Promise<AuthResult<MfaStatus>>;
  disableTotp(factorId: string): Promise<AuthResult<null>>;
}

export function createAuthService(options: AuthServiceOptions): AuthService {
  const { gateway, store } = options;
  const now = options.now ?? Date.now;

  async function persist(session: AuthSession): Promise<void> {
    await store.save(session);
  }

  async function restore(): Promise<AuthSession | null> {
    const stored = await store.load();
    if (stored === null) {
      return null;
    }
    if (isSessionValid(stored, now())) {
      return stored;
    }
    try {
      const refreshed = await gateway.refresh(stored.refreshToken);
      await persist(refreshed.session);
      return refreshed.session;
    } catch {
      await store.clear();
      return null;
    }
  }

  return {
    async signUp(input) {
      const email = validateEmail(input.email);
      if (!email.ok) return email;
      const password = validatePassword(input.password);
      if (!password.ok) return password;
      const name = validateFullName(input.fullName);
      if (!name.ok) return name;

      try {
        const result = await gateway.signUp({
          email: email.data,
          password: password.data,
          fullName: name.data,
          emailRedirectTo: input.emailRedirectTo,
        });
        if (result.session !== null) {
          await persist(result.session);
        }
        return {
          ok: true,
          data: {
            requiresEmailConfirmation: result.session === null,
            session: result.session,
          },
        };
      } catch (error) {
        return mapGatewayError(error);
      }
    },

    async signIn(input) {
      const email = validateEmail(input.email);
      if (!email.ok) return email;

      try {
        const result = await gateway.signIn({ email: email.data, password: input.password });
        await persist(result.session);
        return { ok: true, data: result.session };
      } catch (error) {
        return mapGatewayError(error);
      }
    },

    async signOut() {
      try {
        await gateway.signOut();
      } catch (error) {
        return mapGatewayError(error);
      } finally {
        await store.clear();
      }
      return { ok: true, data: null };
    },

    async requestPasswordReset(emailInput, redirectTo) {
      const email = validateEmail(emailInput);
      if (!email.ok) return email;
      try {
        await gateway.requestPasswordReset(email.data, redirectTo);
        return { ok: true, data: null };
      } catch (error) {
        return mapGatewayError(error);
      }
    },

    async updatePassword(passwordInput) {
      const password = validatePassword(passwordInput);
      if (!password.ok) return password;
      try {
        await gateway.updatePassword(password.data);
        return { ok: true, data: null };
      } catch (error) {
        return mapGatewayError(error);
      }
    },

    restoreSession: restore,

    getValidSession: restore,

    async enrollTotp() {
      try {
        return { ok: true, data: await gateway.enrollTotp() };
      } catch (error) {
        return mapGatewayError(error);
      }
    },

    async confirmTotp(factorId, code) {
      const trimmed = code.trim();
      if (!/^[0-9]{6}$/.test(trimmed)) {
        return authFailure('invalid_mfa_code');
      }
      try {
        const challenge = await gateway.challengeTotp(factorId);
        await gateway.verifyTotp({ factorId, challengeId: challenge.challengeId, code: trimmed });
        return { ok: true, data: null };
      } catch (error) {
        return mapGatewayError(error);
      }
    },

    async mfaStatus() {
      try {
        return { ok: true, data: await gateway.mfaStatus() };
      } catch (error) {
        return mapGatewayError(error);
      }
    },

    async disableTotp(factorId) {
      try {
        await gateway.unenrollTotp(factorId);
        return { ok: true, data: null };
      } catch (error) {
        return mapGatewayError(error);
      }
    },
  };
}

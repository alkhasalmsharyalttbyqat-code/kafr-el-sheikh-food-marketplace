export type PlatformRole = 'customer' | 'admin' | 'super_admin';

export type RestaurantRole = 'owner' | 'manager' | 'staff';

export interface AuthUser {
  readonly id: string;
  readonly email: string | null;
  readonly emailConfirmed: boolean;
}

export interface AuthSession {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** Unix epoch seconds, as issued by the auth server. */
  readonly expiresAt: number;
  readonly user: AuthUser;
}

export type AuthErrorCode =
  | 'invalid_email'
  | 'weak_password'
  | 'invalid_name'
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'email_taken'
  | 'rate_limited'
  | 'session_expired'
  | 'mfa_required'
  | 'invalid_mfa_code'
  | 'network'
  | 'unexpected';

export interface AuthFailure {
  readonly ok: false;
  readonly code: AuthErrorCode;
  readonly messageAr: string;
}

export interface AuthSuccess<T> {
  readonly ok: true;
  readonly data: T;
}

export type AuthResult<T> = AuthSuccess<T> | AuthFailure;

export interface SignUpInput {
  readonly email: string;
  readonly password: string;
  readonly fullName: string;
  readonly emailRedirectTo?: string;
}

export interface SignInInput {
  readonly email: string;
  readonly password: string;
}

export type AssuranceLevel = 'aal1' | 'aal2' | null;

export interface MfaStatus {
  readonly currentLevel: AssuranceLevel;
  /** What the server would grant after a challenge; null when no factor is enrolled. */
  readonly nextLevel: AssuranceLevel;
  readonly verifiedFactors: number;
  readonly verifiedFactorId: string | null;
}

export interface TotpEnrollment {
  readonly factorId: string;
  readonly qrCode: string;
  readonly secret: string;
}

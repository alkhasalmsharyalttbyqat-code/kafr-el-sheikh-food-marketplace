import type { AuthSession } from './types';

export interface SessionStore {
  load(): Promise<AuthSession | null>;
  save(session: AuthSession): Promise<void>;
  clear(): Promise<void>;
}

export interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SecureStorageLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export const DEFAULT_SESSION_KEY = 'kfs.auth.session';

/** Default clock skew before a token is considered expired (30 seconds). */
export const DEFAULT_EXPIRY_SKEW_MS = 30_000;

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  const user = candidate.user as Record<string, unknown> | undefined;
  return (
    typeof candidate.accessToken === 'string' &&
    typeof candidate.refreshToken === 'string' &&
    typeof candidate.expiresAt === 'number' &&
    typeof user === 'object' &&
    user !== null &&
    typeof user.id === 'string'
  );
}

export function parseSession(raw: string | null): AuthSession | null {
  if (raw === null || raw === '') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isAuthSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function isSessionValid(
  session: AuthSession,
  nowMs: number = Date.now(),
  skewMs: number = DEFAULT_EXPIRY_SKEW_MS,
): boolean {
  return session.expiresAt * 1000 - skewMs > nowMs;
}

export function createMemorySessionStore(initial: AuthSession | null = null): SessionStore {
  let current = initial;
  return {
    load: () => Promise.resolve(current),
    save: (session) => {
      current = session;
      return Promise.resolve();
    },
    clear: () => {
      current = null;
      return Promise.resolve();
    },
  };
}

export function createWebSessionStore(
  storage: WebStorageLike,
  key: string = DEFAULT_SESSION_KEY,
): SessionStore {
  return {
    load: () => Promise.resolve(parseSession(storage.getItem(key))),
    save: (session) => {
      storage.setItem(key, JSON.stringify(session));
      return Promise.resolve();
    },
    clear: () => {
      storage.removeItem(key);
      return Promise.resolve();
    },
  };
}

export function createSecureSessionStore(
  storage: SecureStorageLike,
  key: string = DEFAULT_SESSION_KEY,
): SessionStore {
  return {
    load: async () => parseSession(await storage.getItemAsync(key)),
    save: async (session) => {
      await storage.setItemAsync(key, JSON.stringify(session));
    },
    clear: async () => {
      await storage.deleteItemAsync(key);
    },
  };
}

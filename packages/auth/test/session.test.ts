import { describe, expect, it } from 'vitest';

import {
  createMemorySessionStore,
  createSecureSessionStore,
  createWebSessionStore,
  isSessionValid,
  parseSession,
} from '../src/session';
import type { AuthSession } from '../src/types';

const session: AuthSession = {
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: 1_800_000_000,
  user: { id: 'c1000000-0000-0000-0000-000000000001', email: 'a@b.test', emailConfirmed: true },
};

describe('memory session store', () => {
  it('saves, loads and clears', async () => {
    const store = createMemorySessionStore();
    expect(await store.load()).toBeNull();
    await store.save(session);
    expect(await store.load()).toEqual(session);
    await store.clear();
    expect(await store.load()).toBeNull();
  });
});

describe('web session store', () => {
  it('round-trips through a storage implementation', async () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
    const store = createWebSessionStore(storage, 'kfs.test');
    await store.save(session);
    expect(data.get('kfs.test')).toBeTypeOf('string');
    expect(await store.load()).toEqual(session);
    await store.clear();
    expect(await store.load()).toBeNull();
  });
});

describe('secure session store', () => {
  it('uses the async adapter', async () => {
    let value: string | null = null;
    const store = createSecureSessionStore({
      getItemAsync: () => Promise.resolve(value),
      setItemAsync: (_key, next) => {
        value = next;
        return Promise.resolve();
      },
      deleteItemAsync: () => {
        value = null;
        return Promise.resolve();
      },
    });
    await store.save(session);
    expect(await store.load()).toEqual(session);
    await store.clear();
    expect(await store.load()).toBeNull();
  });
});

describe('parseSession', () => {
  it('rejects malformed payloads', () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession('')).toBeNull();
    expect(parseSession('{')).toBeNull();
    expect(parseSession('{"accessToken":"x"}')).toBeNull();
  });

  it('accepts a complete session', () => {
    expect(parseSession(JSON.stringify(session))).toEqual(session);
  });
});

describe('isSessionValid', () => {
  it('treats a session inside the skew window as expired', () => {
    const nowMs = 1_800_000_000_000;
    expect(isSessionValid(session, nowMs - 120_000)).toBe(true);
    expect(isSessionValid(session, nowMs - 10_000)).toBe(false);
    expect(isSessionValid(session, nowMs + 60_000)).toBe(false);
  });
});

import { createSecureStorage, type AsyncKeyValueStore } from './secureStore';

function fakeStore(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial));
  const calls: string[] = [];
  const store: AsyncKeyValueStore = {
    async getItemAsync(key) {
      calls.push(`get:${key}`);
      return entries.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      calls.push(`set:${key}`);
      entries.set(key, value);
    },
    async deleteItemAsync(key) {
      calls.push(`delete:${key}`);
      entries.delete(key);
    },
  };
  return { store, entries, calls };
}

describe('createSecureStorage', () => {
  it('maps the async secure-store API onto the session storage API', async () => {
    const { store, calls } = fakeStore();
    const storage = createSecureStorage(store);

    await storage.setItem('kfs.auth.session', '{"a":1}');
    expect(await storage.getItem('kfs.auth.session')).toBe('{"a":1}');

    await storage.removeItem('kfs.auth.session');
    expect(await storage.getItem('kfs.auth.session')).toBeNull();
    expect(calls).toEqual([
      'set:kfs.auth.session',
      'get:kfs.auth.session',
      'delete:kfs.auth.session',
      'get:kfs.auth.session',
    ]);
  });
});

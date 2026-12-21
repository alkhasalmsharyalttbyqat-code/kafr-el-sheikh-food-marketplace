import { describe, expect, it } from 'vitest';
import { buildAssetPath } from '../src/paths';

const RESTAURANT_ID = 'f1000000-0000-0000-0000-000000000001';

describe('buildAssetPath', () => {
  it('builds a menu path under the restaurant folder', () => {
    const result = buildAssetPath({
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      mime: 'image/webp',
      token: 'abc12345',
    });

    expect(result).toEqual({
      ok: true,
      data: `restaurants/${RESTAURANT_ID}/menu/abc12345.webp`,
    });
  });

  it('builds a cover path', () => {
    const result = buildAssetPath({
      restaurantId: RESTAURANT_ID,
      kind: 'cover',
      mime: 'image/webp',
      token: 'cover0001',
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.endsWith('/cover/cover0001.webp')).toBe(true);
  });

  it('rejects a malformed restaurant id', () => {
    const result = buildAssetPath({
      restaurantId: '../other',
      kind: 'menu',
      mime: 'image/webp',
      token: 'abc12345',
    });

    expect(result).toMatchObject({ ok: false, code: 'invalid_path' });
  });

  it('rejects a token with separators', () => {
    const result = buildAssetPath({
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      mime: 'image/webp',
      token: '../escape',
    });

    expect(result).toMatchObject({ ok: false, code: 'invalid_path' });
  });

  it('rejects an unknown asset kind', () => {
    const result = buildAssetPath({
      restaurantId: RESTAURANT_ID,
      kind: 'invoice' as never,
      mime: 'image/webp',
      token: 'abc12345',
    });

    expect(result).toMatchObject({ ok: false, code: 'invalid_path' });
  });
});

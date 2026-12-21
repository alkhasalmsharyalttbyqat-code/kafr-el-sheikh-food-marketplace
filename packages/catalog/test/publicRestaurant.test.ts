import { describe, expect, it } from 'vitest';
import {
  parsePublicRestaurant,
  publicRestaurantPath,
  publicRestaurantUrl,
} from '../src/publicRestaurant';
import { publicRestaurantPayload } from './fixtures';

describe('parsePublicRestaurant', () => {
  it('accepts the payload returned by the database function', () => {
    const result = parsePublicRestaurant(publicRestaurantPayload());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data?.restaurant.name_ar).toBe('كشري الشيخ');
  });

  it('returns null for a missing page', () => {
    const result = parsePublicRestaurant(null);
    expect(result).toEqual({ ok: true, data: null });
  });

  it('rejects a payload without the menu', () => {
    const payload = publicRestaurantPayload() as Record<string, unknown>;
    delete payload.menu;
    expect(parsePublicRestaurant(payload)).toMatchObject({ ok: false, code: 'unexpected' });
  });

  it('rejects an invalid slug inside the payload', () => {
    const payload = publicRestaurantPayload();
    payload.restaurant.slug = 'Koshary Sheikh!';
    expect(parsePublicRestaurant(payload)).toMatchObject({ ok: false });
  });

  it('accepts numeric strings from Postgres', () => {
    const payload = publicRestaurantPayload();
    const withStrings = JSON.parse(
      JSON.stringify(payload).replace('"rating_avg":4.5', '"rating_avg":"4.50"'),
    ) as unknown;
    const result = parsePublicRestaurant(withStrings);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data?.restaurant.rating_avg).toBe(4.5);
  });
});

describe('publicRestaurantPath', () => {
  it('builds the public path', () => {
    expect(publicRestaurantPath('koshary-el-sheikh')).toEqual({
      ok: true,
      data: '/r/koshary-el-sheikh',
    });
  });

  it('rejects uppercase or spaced slugs', () => {
    expect(publicRestaurantPath('Koshary El Sheikh')).toMatchObject({
      ok: false,
      code: 'invalid_slug',
    });
  });
});

describe('publicRestaurantUrl', () => {
  it('builds an absolute https url', () => {
    expect(publicRestaurantUrl('https://kafr-food.test', 'koshary-el-sheikh')).toEqual({
      ok: true,
      data: 'https://kafr-food.test/r/koshary-el-sheikh',
    });
  });

  it('allows http only for local development', () => {
    expect(publicRestaurantUrl('http://localhost:5173', 'koshary').ok).toBe(true);
    expect(publicRestaurantUrl('http://kafr-food.test', 'koshary')).toMatchObject({
      ok: false,
      code: 'invalid_url',
    });
  });

  it('rejects a malformed origin', () => {
    expect(publicRestaurantUrl('kafr-food.test', 'koshary')).toMatchObject({
      ok: false,
      code: 'invalid_url',
    });
  });
});

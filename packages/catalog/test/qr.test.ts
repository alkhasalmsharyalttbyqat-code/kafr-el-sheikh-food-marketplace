import { describe, expect, it } from 'vitest';
import { MAX_QR_PAYLOAD_LENGTH, restaurantQrDataUrl, restaurantQrSvg } from '../src/qr';

const URL = 'https://kafr-food.test/r/koshary-el-sheikh';

describe('restaurantQrSvg', () => {
  it('renders an svg document', async () => {
    const result = await restaurantQrSvg(URL);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toContain('<svg');
      expect(result.data).toContain('</svg>');
    }
  });

  it('is deterministic for the same payload', async () => {
    const first = await restaurantQrSvg(URL);
    const second = await restaurantQrSvg(URL);
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) expect(first.data).toBe(second.data);
  });

  it('produces a different symbol for a different restaurant', async () => {
    const first = await restaurantQrSvg(URL);
    const second = await restaurantQrSvg('https://kafr-food.test/r/another-shop');
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) expect(first.data).not.toBe(second.data);
  });

  it('rejects text that is not a url', async () => {
    expect(await restaurantQrSvg('koshary')).toMatchObject({
      ok: false,
      code: 'invalid_url',
    });
  });

  it('rejects a non-http protocol', async () => {
    expect(await restaurantQrSvg('ftp://kafr-food.test/r/x')).toMatchObject({
      ok: false,
      code: 'invalid_url',
    });
  });

  it('rejects an oversized payload', async () => {
    const longUrl = `https://kafr-food.test/r/${'a'.repeat(MAX_QR_PAYLOAD_LENGTH)}`;
    expect(await restaurantQrSvg(longUrl)).toMatchObject({ ok: false, code: 'invalid_url' });
  });
});

describe('restaurantQrDataUrl', () => {
  it('renders a png data url', async () => {
    const result = await restaurantQrDataUrl(URL);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('rejects an empty payload', async () => {
    expect(await restaurantQrDataUrl('   ')).toMatchObject({ ok: false, code: 'invalid_url' });
  });
});

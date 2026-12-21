import { describe, expect, it, vi } from 'vitest';
import { prepareWebpUpload, type ImageTransformer } from '../src/webp';
import { MAX_IMAGE_BYTES } from '../src/limits';
import { jpegBytes, pngBytes, textBytes, webpBytes } from './helpers';

const RESTAURANT_ID = 'f1000000-0000-0000-0000-000000000001';

function transformerReturning(bytes: Uint8Array): ImageTransformer {
  return { toWebp: async () => bytes };
}

describe('prepareWebpUpload', () => {
  it('converts a jpeg and returns a webp upload plan', async () => {
    const bytes = jpegBytes();
    const result = await prepareWebpUpload({
      candidate: { name: 'dish.jpg', declaredType: 'image/jpeg', size: bytes.length, bytes },
      transformer: transformerReturning(webpBytes(64)),
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      token: 'item00001',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.path).toBe(`restaurants/${RESTAURANT_ID}/menu/item00001.webp`);
      expect(result.data.contentType).toBe('image/webp');
      expect(result.data.originalBytes).toBe(bytes.length);
    }
  });

  it('passes the resize budget to the transformer', async () => {
    const bytes = pngBytes();
    const toWebp = vi.fn(async () => webpBytes(16));

    await prepareWebpUpload({
      candidate: { name: 'dish.png', declaredType: 'image/png', size: bytes.length, bytes },
      transformer: { toWebp },
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      token: 'item00002',
    });

    expect(toWebp).toHaveBeenCalledWith(
      expect.objectContaining({ mime: 'image/png', maxSide: 1600, quality: 0.82 }),
    );
  });

  it('reports a conversion failure when the transformer throws', async () => {
    const bytes = jpegBytes();
    const result = await prepareWebpUpload({
      candidate: { name: 'dish.jpg', declaredType: 'image/jpeg', size: bytes.length, bytes },
      transformer: {
        toWebp: async () => {
          throw new Error('decoder crashed');
        },
      },
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      token: 'item00003',
    });

    expect(result).toMatchObject({ ok: false, code: 'conversion_failed' });
  });

  it('maps an abort during conversion to the aborted code', async () => {
    const bytes = jpegBytes();
    const abort = new Error('aborted');
    abort.name = 'AbortError';

    const result = await prepareWebpUpload({
      candidate: { name: 'dish.jpg', declaredType: 'image/jpeg', size: bytes.length, bytes },
      transformer: {
        toWebp: async () => {
          throw abort;
        },
      },
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      token: 'item00004',
    });

    expect(result).toMatchObject({ ok: false, code: 'aborted' });
  });

  it('stops before converting when the signal is already aborted', async () => {
    const bytes = jpegBytes();
    const toWebp = vi.fn(async () => webpBytes(16));
    const controller = new AbortController();
    controller.abort();

    const result = await prepareWebpUpload({
      candidate: { name: 'dish.jpg', declaredType: 'image/jpeg', size: bytes.length, bytes },
      transformer: { toWebp },
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      token: 'item00005',
      signal: controller.signal,
    });

    expect(result).toMatchObject({ ok: false, code: 'aborted' });
    expect(toWebp).not.toHaveBeenCalled();
  });

  it('rejects a converted file that still exceeds the limit', async () => {
    const bytes = jpegBytes();
    const result = await prepareWebpUpload({
      candidate: { name: 'dish.jpg', declaredType: 'image/jpeg', size: bytes.length, bytes },
      transformer: transformerReturning(new Uint8Array(MAX_IMAGE_BYTES + 1)),
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      token: 'item00006',
    });

    expect(result).toMatchObject({ ok: false, code: 'too_large' });
  });

  it('propagates validation failures without touching the transformer', async () => {
    const bytes = textBytes();
    const toWebp = vi.fn(async () => webpBytes(16));

    const result = await prepareWebpUpload({
      candidate: { name: 'fake.png', declaredType: 'image/png', size: bytes.length, bytes },
      transformer: { toWebp },
      restaurantId: RESTAURANT_ID,
      kind: 'menu',
      token: 'item00007',
    });

    expect(result).toMatchObject({ ok: false, code: 'unsupported_type' });
    expect(toWebp).not.toHaveBeenCalled();
  });
});

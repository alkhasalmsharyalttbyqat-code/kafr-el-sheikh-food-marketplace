import { describe, expect, it } from 'vitest';
import { sniffImageMime } from '../src/mime';
import { jpegBytes, pngBytes, textBytes, webpBytes } from './helpers';

describe('sniffImageMime', () => {
  it('detects a jpeg signature', () => {
    expect(sniffImageMime(jpegBytes())).toBe('image/jpeg');
  });

  it('detects a png signature', () => {
    expect(sniffImageMime(pngBytes())).toBe('image/png');
  });

  it('detects a webp container', () => {
    expect(sniffImageMime(webpBytes())).toBe('image/webp');
  });

  it('returns null for text content', () => {
    expect(sniffImageMime(textBytes())).toBeNull();
  });

  it('returns null for truncated signatures', () => {
    expect(sniffImageMime(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(sniffImageMime(new Uint8Array([0x89, 0x50]))).toBeNull();
    expect(sniffImageMime(new Uint8Array([]))).toBeNull();
  });
});

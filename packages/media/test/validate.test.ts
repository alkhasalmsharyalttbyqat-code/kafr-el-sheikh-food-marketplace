import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_BYTES } from '../src/limits';
import { validateImageCandidate } from '../src/validate';
import { jpegBytes, pngBytes, textBytes } from './helpers';

describe('validateImageCandidate', () => {
  it('accepts a real png and reports it as verified', () => {
    const bytes = pngBytes();
    const result = validateImageCandidate({
      name: 'dish.png',
      declaredType: 'image/png',
      size: bytes.length,
      bytes,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual({
        mime: 'image/png',
        extension: 'png',
        size: bytes.length,
        verified: true,
      });
    }
  });

  it('accepts jpeg files with the jpg extension', () => {
    const bytes = jpegBytes();
    const result = validateImageCandidate({
      name: 'cover.JPG',
      declaredType: 'image/jpeg',
      size: bytes.length,
      bytes,
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.mime).toBe('image/jpeg');
  });

  it('rejects empty files', () => {
    const result = validateImageCandidate({ name: 'dish.png', size: 0 });
    expect(result).toMatchObject({ ok: false, code: 'empty_file' });
  });

  it('rejects files above the five megabyte limit', () => {
    const result = validateImageCandidate({ name: 'dish.png', size: MAX_IMAGE_BYTES + 1 });
    expect(result).toMatchObject({ ok: false, code: 'too_large' });
  });

  it('rejects svg uploads', () => {
    const result = validateImageCandidate({ name: 'logo.svg', size: 2048 });
    expect(result).toMatchObject({ ok: false, code: 'unsupported_type' });
  });

  it('rejects a declared type outside the allow list', () => {
    const result = validateImageCandidate({
      name: 'photo.gif',
      declaredType: 'image/gif',
      size: 2048,
    });
    expect(result).toMatchObject({ ok: false, code: 'unsupported_type' });
  });

  it('rejects a declared type that contradicts the magic bytes', () => {
    const bytes = pngBytes();
    const result = validateImageCandidate({
      name: 'photo.png',
      declaredType: 'image/jpeg',
      size: bytes.length,
      bytes,
    });
    expect(result).toMatchObject({ ok: false, code: 'extension_mismatch' });
  });

  it('rejects png bytes hidden behind a jpg name', () => {
    const bytes = pngBytes();
    const result = validateImageCandidate({
      name: 'photo.jpg',
      declaredType: 'image/png',
      size: bytes.length,
      bytes,
    });
    expect(result).toMatchObject({ ok: false, code: 'extension_mismatch' });
  });

  it('rejects text bytes renamed to png', () => {
    const bytes = textBytes();
    const result = validateImageCandidate({
      name: 'invoice.png',
      declaredType: 'image/png',
      size: bytes.length,
      bytes,
    });
    expect(result).toMatchObject({ ok: false, code: 'unsupported_type' });
  });

  it('rejects names that try to escape the folder', () => {
    const result = validateImageCandidate({ name: '../../etc/passwd.png', size: 2048 });
    expect(result).toMatchObject({ ok: false, code: 'invalid_path' });
  });

  it('reports unverified when the bytes were not read yet', () => {
    const result = validateImageCandidate({ name: 'dish.webp', size: 4096 });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.verified).toBe(false);
  });

  it('rejects a truncated read', () => {
    const bytes = pngBytes();
    const result = validateImageCandidate({
      name: 'dish.png',
      declaredType: 'image/png',
      size: bytes.length + 10,
      bytes,
    });
    expect(result).toMatchObject({ ok: false, code: 'unreadable_file' });
  });
});

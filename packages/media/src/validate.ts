import { mediaFailure, mediaSuccess, type MediaResult } from './errors';
import { EXTENSIONS_BY_MIME, MAX_IMAGE_BYTES, MIME_BY_EXTENSION } from './limits';
import { sniffImageMime, type ImageMime } from './mime';

export interface ImageCandidate {
  readonly name: string;
  readonly declaredType?: string | null;
  readonly size: number;
  readonly bytes?: Uint8Array;
}

export interface ValidatedImage {
  readonly mime: ImageMime;
  readonly extension: string;
  readonly size: number;
  /** True when the magic bytes were read and matched the declared type. */
  readonly verified: boolean;
}

const UNSAFE_NAME = /[\\/]|\.\./;

export function extensionOf(name: string): string {
  const trimmed = name.trim().toLowerCase();
  const dot = trimmed.lastIndexOf('.');
  if (dot < 0 || dot === trimmed.length - 1) return '';
  return trimmed.slice(dot + 1);
}

function normalizeDeclared(declaredType: string): ImageMime | null {
  const value = declaredType.trim().toLowerCase();
  if (value === 'image/jpg') return 'image/jpeg';
  if (value === 'image/jpeg' || value === 'image/png' || value === 'image/webp') {
    return value;
  }
  return null;
}

export function validateImageCandidate(candidate: ImageCandidate): MediaResult<ValidatedImage> {
  if (UNSAFE_NAME.test(candidate.name)) return mediaFailure('invalid_path');
  if (!Number.isFinite(candidate.size) || candidate.size <= 0) return mediaFailure('empty_file');
  if (candidate.size > MAX_IMAGE_BYTES) return mediaFailure('too_large');

  const extension = extensionOf(candidate.name);
  const extensionMime = MIME_BY_EXTENSION[extension];
  if (extension === '' || extensionMime === undefined) return mediaFailure('unsupported_type');

  const declared = candidate.declaredType ? normalizeDeclared(candidate.declaredType) : null;
  if (candidate.declaredType && declared === null) return mediaFailure('unsupported_type');
  if (declared !== null && declared !== extensionMime) return mediaFailure('extension_mismatch');

  if (candidate.bytes === undefined) {
    return mediaSuccess({
      mime: extensionMime,
      extension,
      size: candidate.size,
      verified: false,
    });
  }

  if (candidate.bytes.length === 0) return mediaFailure('empty_file');
  if (candidate.bytes.length !== candidate.size) return mediaFailure('unreadable_file');

  const sniffed = sniffImageMime(candidate.bytes);
  if (sniffed === null) return mediaFailure('unsupported_type');
  if (declared !== null && declared !== sniffed) return mediaFailure('mime_mismatch');

  const allowedExtensions = EXTENSIONS_BY_MIME[sniffed];
  if (!allowedExtensions.includes(extension)) return mediaFailure('extension_mismatch');

  return mediaSuccess({
    mime: sniffed,
    extension,
    size: candidate.size,
    verified: true,
  });
}

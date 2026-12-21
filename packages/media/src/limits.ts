import type { ImageMime } from './mime';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_SIDE = 1600;
export const WEBP_QUALITY = 0.82;

export const ALLOWED_IMAGE_MIME_TYPES: readonly ImageMime[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export const EXTENSIONS_BY_MIME: Readonly<Record<ImageMime, readonly string[]>> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};

export const MIME_BY_EXTENSION: Readonly<Record<string, ImageMime>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

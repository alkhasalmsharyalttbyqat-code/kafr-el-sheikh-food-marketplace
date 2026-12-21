import { mediaFailure, mediaSuccess, type MediaResult } from './errors';
import { EXTENSIONS_BY_MIME } from './limits';
import type { ImageMime } from './mime';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_PATTERN = /^[a-z0-9]{8,40}$/;

export const ASSET_KINDS = ['logo', 'cover', 'menu', 'category'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export interface AssetPathInput {
  readonly restaurantId: string;
  readonly kind: AssetKind;
  readonly mime: ImageMime;
  /** Random, client-generated name segment. Never the uploaded file name. */
  readonly token: string;
}

/**
 * Path contract of section 13.1: restaurants/{restaurant_id}/{kind}/{random}.webp
 */
export function buildAssetPath(input: AssetPathInput): MediaResult<string> {
  if (!UUID_PATTERN.test(input.restaurantId)) return mediaFailure('invalid_path');
  if (!ASSET_KINDS.includes(input.kind)) return mediaFailure('invalid_path');
  if (!TOKEN_PATTERN.test(input.token)) return mediaFailure('invalid_path');

  const extension = EXTENSIONS_BY_MIME[input.mime][0];
  if (extension === undefined) return mediaFailure('invalid_path');

  return mediaSuccess(
    `restaurants/${input.restaurantId}/${input.kind}/${input.token}.${extension}`,
  );
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

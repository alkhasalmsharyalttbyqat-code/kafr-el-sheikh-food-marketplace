import { mediaFailure, mediaSuccess, type MediaResult } from './errors';
import { MAX_IMAGE_BYTES, MAX_IMAGE_SIDE, WEBP_QUALITY } from './limits';
import type { ImageMime } from './mime';
import { buildAssetPath, type AssetKind } from './paths';
import { validateImageCandidate, type ImageCandidate } from './validate';

export interface WebpTransformInput {
  readonly bytes: Uint8Array;
  readonly mime: ImageMime;
  readonly maxSide: number;
  readonly quality: number;
  readonly signal?: AbortSignal;
}

/**
 * Implemented by the caller: Canvas in the browser, sharp on a server.
 * Keeping it injected lets the pipeline stay testable and dependency-free.
 */
export interface ImageTransformer {
  toWebp(input: WebpTransformInput): Promise<Uint8Array>;
}

export interface WebpUploadPlan {
  readonly path: string;
  readonly contentType: 'image/webp';
  readonly bytes: Uint8Array;
  readonly originalBytes: number;
  readonly restaurantId: string;
  readonly kind: AssetKind;
}

export interface PrepareWebpUploadInput {
  readonly candidate: ImageCandidate;
  readonly transformer: ImageTransformer;
  readonly restaurantId: string;
  readonly kind: AssetKind;
  readonly token: string;
  readonly signal?: AbortSignal;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
}

export async function prepareWebpUpload(
  input: PrepareWebpUploadInput,
): Promise<MediaResult<WebpUploadPlan>> {
  if (input.signal?.aborted) return mediaFailure('aborted');

  const validated = validateImageCandidate(input.candidate);
  if (!validated.ok) return validated;
  if (input.candidate.bytes === undefined) return mediaFailure('unreadable_file');

  let converted: Uint8Array;
  try {
    converted = await input.transformer.toWebp({
      bytes: input.candidate.bytes,
      mime: validated.data.mime,
      maxSide: MAX_IMAGE_SIDE,
      quality: WEBP_QUALITY,
      signal: input.signal,
    });
  } catch (error) {
    return mediaFailure(isAbortError(error) ? 'aborted' : 'conversion_failed');
  }

  if (input.signal?.aborted) return mediaFailure('aborted');
  if (converted.length === 0) return mediaFailure('conversion_failed');
  if (converted.length > MAX_IMAGE_BYTES) return mediaFailure('too_large');

  const path = buildAssetPath({
    restaurantId: input.restaurantId,
    kind: input.kind,
    mime: 'image/webp',
    token: input.token,
  });
  if (!path.ok) return path;

  return mediaSuccess({
    path: path.data,
    contentType: 'image/webp',
    bytes: converted,
    originalBytes: validated.data.size,
    restaurantId: input.restaurantId,
    kind: input.kind,
  });
}

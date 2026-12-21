import QRCode from 'qrcode';
import { catalogFailure, catalogSuccess, type CatalogResult } from './errors';

export const MAX_QR_PAYLOAD_LENGTH = 512;

const QR_OPTIONS = {
  errorCorrectionLevel: 'M',
  margin: 1,
  width: 320,
  color: { dark: '#111111', light: '#FFFFFF' },
} as const;

function validatePayload(payload: string): CatalogResult<string> {
  const trimmed = payload.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_QR_PAYLOAD_LENGTH) {
    return catalogFailure('invalid_url');
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return catalogFailure('invalid_url');
    }
  } catch {
    return catalogFailure('invalid_url');
  }
  return catalogSuccess(trimmed);
}

export async function restaurantQrSvg(payload: string): Promise<CatalogResult<string>> {
  const valid = validatePayload(payload);
  if (!valid.ok) return valid;

  try {
    const svg = await QRCode.toString(valid.data, { ...QR_OPTIONS, type: 'svg' });
    return catalogSuccess(svg);
  } catch {
    return catalogFailure('qr_failed');
  }
}

export async function restaurantQrDataUrl(payload: string): Promise<CatalogResult<string>> {
  const valid = validatePayload(payload);
  if (!valid.ok) return valid;

  try {
    const dataUrl = await QRCode.toDataURL(valid.data, QR_OPTIONS);
    return catalogSuccess(dataUrl);
  } catch {
    return catalogFailure('qr_failed');
  }
}

/**
 * WCAG 2.1 contrast utilities used to keep the palette honest.
 * Any token that fails AA must be listed as a documented exception.
 */
export type Hex = string;

export function isHexColor(value: string): boolean {
  return /^#[0-9A-F]{6}$/.test(value);
}

export function hexToRgb(hex: Hex): [number, number, number] {
  if (!isHexColor(hex)) throw new Error(`Invalid hex color: ${hex}`);
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return [r, g, b];
}

function channelToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: Hex): number {
  const [r, g, b] = hexToRgb(hex);
  const luminance =
    0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
  return Number(luminance.toFixed(6));
}

export function contrastRatio(foreground: Hex, background: Hex): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function meetsAA(foreground: Hex, background: Hex, largeText = false): boolean {
  return contrastRatio(foreground, background) >= (largeText ? 3 : 4.5);
}

export function jpegBytes(padding = 32): Uint8Array {
  const bytes = new Uint8Array(3 + padding);
  bytes.set([0xff, 0xd8, 0xff]);
  bytes.fill(0x11, 3);
  return bytes;
}

export function pngBytes(padding = 32): Uint8Array {
  const bytes = new Uint8Array(8 + padding);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.fill(0x22, 8);
  return bytes;
}

export function webpBytes(padding = 32): Uint8Array {
  const bytes = new Uint8Array(12 + padding);
  bytes.set([0x52, 0x49, 0x46, 0x46]);
  bytes.set([0x24, 0x00, 0x00, 0x00], 4);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  bytes.fill(0x33, 12);
  return bytes;
}

export function textBytes(text = 'this is not an image'): Uint8Array {
  return new TextEncoder().encode(text);
}

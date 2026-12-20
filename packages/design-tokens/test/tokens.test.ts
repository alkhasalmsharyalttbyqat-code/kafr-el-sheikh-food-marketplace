import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { contrastRatio, isHexColor, meetsAA } from '../src/contrast';
import { darkColors, lightColors, direction, resolveColors, themes } from '../dist/theme';

const root = fileURLToPath(new URL('..', import.meta.url));

type Palette = Record<string, string>;

describe('color tokens', () => {
  it('uses uppercase #RRGGBB values only', () => {
    for (const palette of [lightColors, darkColors] as Palette[]) {
      for (const value of Object.values(palette)) {
        expect(isHexColor(value)).toBe(true);
      }
    }
  });

  it('keeps body text readable on the surface (AA 4.5:1)', () => {
    expect(meetsAA(lightColors.ink, lightColors.surface)).toBe(true);
    expect(meetsAA(lightColors.inkMuted, lightColors.surface)).toBe(true);
    expect(meetsAA(lightColors.primary, lightColors.surface)).toBe(true);
    expect(meetsAA(lightColors.danger, lightColors.surface)).toBe(true);
    expect(meetsAA(lightColors.successText, lightColors.surface)).toBe(true);
    expect(meetsAA(lightColors.warningText, lightColors.surface)).toBe(true);
  });

  it('keeps fill colors usable for large text only', () => {
    expect(meetsAA(lightColors.success, lightColors.surface, true)).toBe(true);
    expect(meetsAA(lightColors.warning, lightColors.surface, true)).toBe(true);
    expect(meetsAA(lightColors.success, lightColors.surface)).toBe(false);
  });

  it('keeps dark mode text readable on the dark surface', () => {
    expect(meetsAA(darkColors.ink, darkColors.surface)).toBe(true);
    expect(meetsAA(darkColors.inkMuted, darkColors.surface)).toBe(true);
    expect(meetsAA(darkColors.primary, darkColors.surface)).toBe(true);
  });

  it('documents accent as a non-text color (fails AA on white)', () => {
    expect(meetsAA(lightColors.accent, lightColors.surface)).toBe(false);
    expect(meetsAA(lightColors.accent, lightColors.surface, true)).toBe(false);
  });

  it('keeps ink on surface above 15:1 for primary reading', () => {
    expect(contrastRatio(lightColors.ink, lightColors.surface)).toBeGreaterThan(15);
  });

  it('exposes both themes through the resolver', () => {
    expect(resolveColors('light')).toEqual(themes.light);
    expect(resolveColors('dark')).toEqual(themes.dark);
    expect(direction).toBe('rtl');
  });
});

describe('generated artifacts', () => {
  it('emits tokens.css with light and dark scopes', () => {
    const css = readFileSync(join(root, 'dist', 'tokens.css'), 'utf8');
    expect(css).toContain(':root {');
    expect(css).toContain('[data-theme="dark"] {');
    expect(css).toContain('--kfs-color-primary:');
  });

  it('emits a manifest whose counts match the source palette', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'dist', 'manifest.json'), 'utf8')) as {
      counts: { colorLight: number; colorDark: number };
      hash: string;
    };
    expect(manifest.counts.colorLight).toBe(Object.keys(lightColors).length);
    expect(manifest.counts.colorDark).toBe(Object.keys(darkColors).length);
    expect(manifest.hash).toMatch(/^[0-9a-f]{16}$/);
  });
});

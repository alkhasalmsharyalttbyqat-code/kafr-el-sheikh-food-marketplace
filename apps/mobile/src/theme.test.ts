import { lightColors } from '@kfs/design-tokens';

import { colors, radii, rtlText, sizes, spacing } from './theme';

describe('theme', () => {
  it('reads colours straight from the design tokens', () => {
    expect(colors).toBe(lightColors);
  });

  it('converts token strings into numbers React Native accepts', () => {
    for (const value of [
      ...Object.values(spacing),
      ...Object.values(radii),
      ...Object.values(sizes),
    ]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
    expect(spacing.lg).toBe(16);
    expect(radii.pill).toBe(999);
  });

  it('declares right-to-left text explicitly', () => {
    expect(rtlText).toMatchObject({ textAlign: 'right', writingDirection: 'rtl' });
  });
});

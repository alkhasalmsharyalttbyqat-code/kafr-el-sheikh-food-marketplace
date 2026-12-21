import { describe, expect, it } from 'vitest';

import {
  canOpenAdminConsole,
  canOpenRestaurantPortal,
  hasPlatformRole,
  isCityAdmin,
  isSuperAdmin,
  sanitizeSignupMetadata,
} from '../src/roles';

describe('platform roles', () => {
  it('detects each role', () => {
    expect(hasPlatformRole(['customer'], 'customer')).toBe(true);
    expect(hasPlatformRole(['customer'], 'admin')).toBe(false);
    expect(isCityAdmin(['admin'])).toBe(true);
    expect(isSuperAdmin(['super_admin'])).toBe(true);
  });

  it('keeps customers out of the admin console', () => {
    expect(canOpenAdminConsole(['customer'])).toBe(false);
    expect(canOpenAdminConsole(['admin'])).toBe(true);
    expect(canOpenAdminConsole(['super_admin'])).toBe(true);
  });
});

describe('restaurant portal access', () => {
  it('requires an active membership', () => {
    expect(canOpenRestaurantPortal([])).toBe(false);
    expect(canOpenRestaurantPortal([{ role: 'staff', isActive: false }])).toBe(false);
    expect(canOpenRestaurantPortal([{ role: 'owner', isActive: true }])).toBe(true);
  });
});

describe('sanitizeSignupMetadata', () => {
  it('drops anything that looks like a privilege', () => {
    const cleaned = sanitizeSignupMetadata({
      full_name: 'أحمد',
      role: 'super_admin',
      platform_role: 'admin',
      is_admin: true,
      restaurant_role: 'owner',
      city_id: 'b1000000-0000-0000-0000-00000000000a',
    });
    expect(cleaned).toEqual({ full_name: 'أحمد' });
  });
});

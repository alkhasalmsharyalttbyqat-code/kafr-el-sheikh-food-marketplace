import type { PlatformRole, RestaurantRole } from './types';

export interface RestaurantMembership {
  readonly role: RestaurantRole;
  readonly restaurantId?: string;
  readonly isActive?: boolean;
}

export function hasPlatformRole(roles: readonly PlatformRole[], role: PlatformRole): boolean {
  return roles.includes(role);
}

export function isSuperAdmin(roles: readonly PlatformRole[]): boolean {
  return hasPlatformRole(roles, 'super_admin');
}

export function isCityAdmin(roles: readonly PlatformRole[]): boolean {
  return hasPlatformRole(roles, 'admin');
}

/** The admin console is closed to plain customers. */
export function canOpenAdminConsole(roles: readonly PlatformRole[]): boolean {
  return isSuperAdmin(roles) || isCityAdmin(roles);
}

export function canOpenRestaurantPortal(memberships: readonly RestaurantMembership[]): boolean {
  return memberships.some(
    (membership) => membership.isActive !== false && membership.role !== undefined,
  );
}

export const PRIVILEGED_METADATA_KEYS: readonly string[] = [
  'role',
  'roles',
  'platform_role',
  'is_admin',
  'is_super_admin',
  'restaurant_role',
  'restaurant_id',
  'city_id',
];

/**
 * Signup metadata is client-controlled. Only presentation fields are allowed
 * through; anything that looks like a privilege is dropped before it reaches
 * the server (which ignores it anyway, see handle_new_user).
 */
export function sanitizeSignupMetadata(
  metadata: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (PRIVILEGED_METADATA_KEYS.includes(key)) {
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

import { clearTenantSlug, saveTenantSlug, type TenantProfile } from '../api/onboardingApi';
import type { User } from '../types';

function cleanSlug(value?: string | null): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return normalized || null;
}

/**
 * Ensures a fetched tenant profile strictly belongs to the authenticated user's tenant.
 */
export function isMatchingTenantProfile(
  user: Pick<User, 'tenantId'> | null | undefined,
  profile: TenantProfile | null | undefined
): profile is TenantProfile {
  if (!profile || !user?.tenantId) return false;
  return profile.id === user.tenantId;
}

export interface TenantSyncResult {
  tenantProfile: TenantProfile | null;
  tenantSlug: string;
}

/**
 * Synchronizes active tenant identity & `shams_tenant_slug` strictly from the
 * authenticated user/server response so a stale browser slug (e.g. a previously
 * registered tenant) never leaks across sessions or into `super_admin`.
 */
export function resolveAuthenticatedTenantSync(params: {
  user: Pick<User, 'tenantId' | 'tenantSlug' | 'role'>;
  profile?: TenantProfile | null;
  explicitSlug?: string | null;
}): TenantSyncResult {
  const { user, profile, explicitSlug } = params;
  const matchedProfile = isMatchingTenantProfile(user, profile) ? profile : null;
  const resolvedSlug =
    cleanSlug(matchedProfile?.slug) ??
    cleanSlug(user.tenantSlug) ??
    cleanSlug(explicitSlug);

  if (resolvedSlug) {
    saveTenantSlug(resolvedSlug);
    return { tenantProfile: matchedProfile, tenantSlug: resolvedSlug };
  }

  clearTenantSlug();
  return {
    tenantProfile: matchedProfile,
    tenantSlug: 'shams',
  };
}

/**
 * Resolves the company display name for header/sidebar without ever allowing a
 * mismatched tenant profile to override the authenticated tenant's settings.
 */
export function resolveHeaderBrandName(params: {
  currentUser: Pick<User, 'tenantId' | 'role'> | null | undefined;
  tenantProfile: TenantProfile | null | undefined;
  companyNameAr?: string | null;
  fallbackTitle: string;
}): string {
  const { currentUser, tenantProfile, companyNameAr, fallbackTitle } = params;
  const matchedProfile = isMatchingTenantProfile(currentUser, tenantProfile)
    ? tenantProfile
    : null;
  const settingsName = typeof companyNameAr === 'string' ? companyNameAr.trim() : '';

  if (currentUser?.role === 'super_admin') {
    return settingsName || matchedProfile?.name || fallbackTitle;
  }
  return matchedProfile?.name || settingsName || fallbackTitle;
}

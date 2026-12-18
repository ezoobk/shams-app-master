import type { AdminPlatformUserView, TenantStatusType } from '../../api/superAdminApi';

export interface PlatformUserGroup {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantStatus: TenantStatusType;
  users: AdminPlatformUserView[];
  activeCount: number;
}

export type PlatformUserFilter = 'all' | 'active' | 'inactive' | 'admins' | 'no2fa';

const matches = (u: AdminPlatformUserView, filter: PlatformUserFilter) => {
  if (filter === 'active') return u.isActive;
  if (filter === 'inactive') return !u.isActive;
  if (filter === 'admins') return u.role === 'admin';
  if (filter === 'no2fa') return u.isActive && u.role === 'admin' && !u.twoFactorEnabled;
  return true;
};

/** Users grouped by company (largest first), after the search box and the filter. */
export function groupPlatformUsers(
  users: AdminPlatformUserView[],
  search: string,
  filter: PlatformUserFilter
): PlatformUserGroup[] {
  const q = search.trim().toLowerCase();
  const byTenant = new Map<string, PlatformUserGroup>();
  for (const u of users) {
    if (!matches(u, filter)) continue;
    if (
      q &&
      ![u.username, u.displayName, u.jobTitle, u.tenantName, u.tenantSlug].some((v) => v.toLowerCase().includes(q))
    )
      continue;
    let g = byTenant.get(u.tenantId);
    if (!g) {
      g = {
        tenantId: u.tenantId,
        tenantName: u.tenantName,
        tenantSlug: u.tenantSlug,
        tenantStatus: u.tenantStatus,
        users: [],
        activeCount: 0,
      };
      byTenant.set(u.tenantId, g);
    }
    g.users.push(u);
    if (u.isActive) g.activeCount += 1;
  }
  return [...byTenant.values()].sort(
    (a, b) => b.users.length - a.users.length || a.tenantName.localeCompare(b.tenantName, 'ar')
  );
}

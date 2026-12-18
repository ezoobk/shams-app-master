import { describe, expect, it } from 'vitest';
import type { AdminPlatformUserView } from '../src/api/superAdminApi';
import { groupPlatformUsers } from '../src/views/SuperAdmin/platformUsers';

const user = (over: Partial<AdminPlatformUserView>): AdminPlatformUserView => ({
  tenantId: 't1',
  tenantName: 'ورشة الأرز',
  tenantSlug: 'alarz',
  tenantStatus: 'active',
  id: 'u',
  username: 'u',
  displayName: 'مستخدم',
  role: 'user',
  jobTitle: '',
  isActive: true,
  isOwner: false,
  twoFactorEnabled: false,
  pagesCount: 2,
  createdAt: '2026-12-01T00:00:00Z',
  ...over,
});

const users = [
  user({ id: 'a1', username: 'alarz.owner', role: 'admin', isOwner: true }),
  user({ id: 'a2', username: 'alarz.cashier', isActive: false }),
  user({ id: 'a3', username: 'alarz.acc' }),
  user({ id: 'b1', tenantId: 't2', tenantName: 'مصنع الحديد', tenantSlug: 'steel', username: 'steel.owner', role: 'admin', isOwner: true, twoFactorEnabled: true }),
];

describe('platform users grouping', () => {
  it('groups by company, biggest first, counting active users', () => {
    const groups = groupPlatformUsers(users, '', 'all');
    expect(groups.map((g) => [g.tenantSlug, g.users.length, g.activeCount])).toEqual([
      ['alarz', 3, 2],
      ['steel', 1, 1],
    ]);
  });

  it('searches users and company names', () => {
    expect(groupPlatformUsers(users, 'cashier', 'all').flatMap((g) => g.users.map((u) => u.id))).toEqual(['a2']);
    expect(groupPlatformUsers(users, 'الحديد', 'all').map((g) => g.tenantSlug)).toEqual(['steel']);
  });

  it('filters stopped users and admins without two-step sign-in', () => {
    expect(groupPlatformUsers(users, '', 'inactive').flatMap((g) => g.users.map((u) => u.id))).toEqual(['a2']);
    expect(groupPlatformUsers(users, '', 'no2fa').flatMap((g) => g.users.map((u) => u.id))).toEqual(['a1']);
  });
});

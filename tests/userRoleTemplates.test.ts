import { describe, expect, it } from 'vitest';
import { PAGE_PERMISSIONS } from '../src/context/authPermissions';
import {
  ROLE_TEMPLATES,
  grantedCount,
  permissionSections,
  templatePermissions,
} from '../src/config/userRoleTemplates';

describe('permission sections', () => {
  it('place every page exactly once', () => {
    const pages = permissionSections().flatMap((s) => s.pages);
    expect(new Set(pages).size).toBe(pages.length);
    expect([...pages].sort()).toEqual(Object.keys(PAGE_PERMISSIONS).sort());
  });
});

describe('ready roles', () => {
  it('grant only actions that exist, always with view', () => {
    for (const t of ROLE_TEMPLATES) {
      const perms = templatePermissions(t.id);
      expect(Object.keys(perms).length, t.id).toBeGreaterThan(0);
      for (const [page, actions] of Object.entries(perms)) {
        expect(actions.every((a) => PAGE_PERMISSIONS[page].actions.includes(a)), `${t.id}/${page}`).toBe(true);
        expect(actions, `${t.id}/${page}`).toContain('view');
      }
    }
  });

  it('give a cashier the till and nothing else that changes money', () => {
    const perms = templatePermissions('cashier');
    expect(perms.pos).toEqual(['view', 'sell', 'summary']);
    expect(perms.payments).toBeUndefined();
    expect(perms.invoices).toBeUndefined();
    expect(perms.dashboard).toBeUndefined();
  });

  it('expand "all" to every action of the page', () => {
    expect(templatePermissions('hr').hr).toEqual(PAGE_PERMISSIONS.hr.actions);
  });
});

describe('granted count', () => {
  it('counts known actions only', () => {
    expect(grantedCount('pos', { pos: ['view', 'sell', 'gone'] })).toEqual({
      granted: 2,
      total: PAGE_PERMISSIONS.pos.actions.length,
    });
    expect(grantedCount('pos', {})).toEqual({ granted: 0, total: PAGE_PERMISSIONS.pos.actions.length });
  });
});

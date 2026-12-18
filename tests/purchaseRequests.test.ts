import { describe, expect, it } from 'vitest';
import { daysBetween, deadlineText, genericBuyerLabel, libyaToday } from '../src/config/purchaseRequests';
import { resolveStandalonePage } from '../src/views/Public/standalonePage';
import { PAGE_PERMISSIONS } from '../src/context/authPermissions';
import { permissionSections } from '../src/config/userRoleTemplates';
import { resolveViewFeature } from '../src/config/featureMap';

describe('public purchase requests helpers', () => {
  it('uses the Libyan calendar date', () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Tripoli (UTC+2).
    expect(libyaToday(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });

  it('counts days and words the deadline', () => {
    expect(daysBetween('2026-12-18', '2026-12-25')).toBe(7);
    expect(deadlineText('2026-12-17', '2026-12-18')).toBe('انتهى');
    expect(deadlineText('2026-12-18', '2026-12-18')).toBe('ينتهي اليوم');
    expect(deadlineText('2026-12-19', '2026-12-18')).toBe('ينتهي غداً');
    expect(deadlineText('2026-12-23', '2026-12-18')).toBe('باقٍ 5 أيام');
    expect(deadlineText('2027-01-17', '2026-12-18')).toBe('باقٍ 30 يوماً');
  });

  it('labels a buyer that keeps its name private', () => {
    expect(genericBuyerLabel('طرابلس')).toBe('ورشة في طرابلس');
    expect(genericBuyerLabel('بنغازي', 'نجارة')).toBe('شركة نجارة في بنغازي');
    expect(genericBuyerLabel('')).toBe('ورشة');
  });

  it('opens the public page from ?page=requests', () => {
    expect(resolveStandalonePage({ search: '?page=requests', hash: '' })).toEqual({ kind: 'requests' });
  });

  it('has its own permission, shown on the users page, inside the purchases module', () => {
    expect(PAGE_PERMISSIONS.publicRequests.actions).toEqual(['view', 'create', 'edit', 'delete']);
    expect(permissionSections().some((s) => s.id === 'operations' && s.pages.includes('publicRequests'))).toBe(true);
    expect(resolveViewFeature('publicRequests')).toBe('purchases');
  });
});

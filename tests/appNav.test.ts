import { describe, it, expect } from 'vitest';
import { AR_TRANSLATIONS } from '../src/i18n/ar';
import type { TranslationKey } from '../src/i18n/i18nTypes';
import {
  buildCommandItems,
  buildNavGroups,
  filterCommandItems,
  normalizeSearchText,
  roleLabelKey,
} from '../src/components/layout/navItems';

const t = (key: TranslationKey) => AR_TRANSLATIONS[key];
const allowAll = () => true;
const only =
  (...resources: string[]) =>
  (resource: string) =>
    resources.includes(resource);

describe('App navigation (sidebar + search)', () => {
  it('groups permitted pages and drops empty groups', () => {
    const groups = buildNavGroups(t, only('dashboard', 'invoices', 'payments'), 'user');
    expect(groups.map((g) => g.id)).toEqual(['main', 'operations', 'accounts']);
    expect(groups[1].items.map((i) => i.id)).toEqual(['invoices']);
    expect(groups[0].label).toBeUndefined();
    expect(groups[1].label).toBe(AR_TRANSLATIONS['nav.groupOperations']);
  });

  it('role-only pages follow the role, not permissions', () => {
    const admin = buildNavGroups(t, allowAll, 'admin').flatMap((g) => g.items.map((i) => i.id));
    const user = buildNavGroups(t, allowAll, 'user').flatMap((g) => g.items.map((i) => i.id));
    expect(admin).toContain('billing');
    expect(admin).not.toContain('superAdmin');
    expect(user).not.toContain('billing');
  });

  it('search offers sections only when their page is permitted', () => {
    const commands = buildCommandItems(buildNavGroups(t, only('invoices'), 'user'), t);
    const letters = commands.find((c) => c.key === 'invoices-letters');
    expect(letters?.params).toEqual({ outboundTab: 'letters' });
    expect(letters?.parentLabel).toBe(AR_TRANSLATIONS['nav.invoices']);
    expect(commands.some((c) => c.key === 'hr-attendance')).toBe(false);
  });

  it('matching ignores hamza, taa marbuta and diacritics', () => {
    expect(normalizeSearchText('  الإعدادات  العامة ')).toBe('الاعدادات العامه');
    const commands = buildCommandItems(buildNavGroups(t, allowAll, 'admin'), t);
    expect(filterCommandItems(commands, 'المراسلات').map((c) => c.key)).toEqual(['invoices-letters']);
    expect(filterCommandItems(commands, 'الاعدادات').map((c) => c.key)).toEqual(['settings']);
    expect(filterCommandItems(commands, 'سائق')[0]?.key).toBe('invoices-drivers');
    expect(filterCommandItems(commands, '')).toHaveLength(commands.length);
    expect(filterCommandItems(commands, 'غير موجود')).toEqual([]);
  });

  it('roleLabelKey maps roles to their labels', () => {
    expect(roleLabelKey('super_admin')).toBe('role.superAdmin');
    expect(roleLabelKey('admin')).toBe('role.admin');
    expect(roleLabelKey(undefined)).toBe('role.user');
  });
});

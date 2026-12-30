import { describe, it, expect } from 'vitest';
import { AR_TRANSLATIONS } from '../src/i18n/ar';
import type { TranslationKey } from '../src/i18n/i18nTypes';
import { normalizeNavPreferences } from '../src/config/navPreferences';
import {
  arrangeNavGroups,
  buildCommandItems,
  buildNavGroups,
  filterCommandItems,
  roleLabelKey,
} from '../src/components/layout/navItems';
import { normalizeSearchText } from '../src/utils/searchText';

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

  it('the sections library sits under estimates and needs its own permission', () => {
    const can = only('estimates');
    const commands = buildCommandItems(buildNavGroups(t, can, 'user'), t, can);
    expect(commands.some((c) => c.id === 'estimates')).toBe(true);
    expect(commands.some((c) => c.key === 'estimates-sections')).toBe(false);
    const withLibrary = only('estimates', 'worksOf');
    const full = buildCommandItems(buildNavGroups(t, withLibrary, 'user'), t, withLibrary);
    expect(full.find((c) => c.key === 'estimates-sections')?.params).toEqual({ estimatesSubTab: 'sections' });
    // Someone allowed only the library still gets the estimates page.
    expect(buildNavGroups(t, only('worksOf'), 'user').flatMap((g) => g.items.map((i) => i.id))).toContain('estimates');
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

describe('Sidebar arrangement (plan locks + user choices)', () => {
  const groups = buildNavGroups(t, allowAll, 'admin');
  const ids = (gs: { items: { id: string }[] }[]) => gs.flatMap((g) => g.items.map((i) => i.id));
  const lockHr = (id: string) => (id === 'hr' || id === 'reports' ? 'hr' : null);

  it('moves plan-locked pages to the admin\'s locked list only', () => {
    const admin = arrangeNavGroups(groups, lockHr, [], true);
    expect(admin.locked.map((i) => i.id)).toEqual(['hr', 'reports']);
    expect(ids(admin.visible)).not.toContain('hr');
    expect(ids(admin.available)).not.toContain('reports');
  });

  it('shows plan-locked pages to nobody else', () => {
    const user = arrangeNavGroups(buildNavGroups(t, allowAll, 'user'), lockHr, [], false);
    expect(user.locked).toEqual([]);
    expect(ids(user.visible)).not.toContain('hr');
  });

  it('hides chosen pages from the menu but keeps them searchable', () => {
    const arranged = arrangeNavGroups(groups, () => null, ['payments', 'dashboard'], true);
    expect(ids(arranged.visible)).not.toContain('payments');
    expect(ids(arranged.visible)).toContain('dashboard');
    expect(ids(arranged.available)).toContain('payments');
    expect(buildCommandItems(arranged.available, t).some((c) => c.id === 'payments')).toBe(true);
  });

  it('drops a group whose pages are all hidden', () => {
    const arranged = arrangeNavGroups(groups, () => null, ['customers', 'payments'], true);
    expect(arranged.visible.some((g) => g.id === 'accounts')).toBe(false);
  });
});

describe('normalizeNavPreferences', () => {
  it('keeps valid unique tab ids and never hides the dashboard', () => {
    expect(normalizeNavPreferences({ hidden: ['hr', 'hr', 'dashboard', 'bad id', 5, 'reports'] })).toEqual({
      hidden: ['hr', 'reports'],
      hideLocked: false,
    });
  });

  it('falls back to nothing hidden for unknown shapes', () => {
    expect(normalizeNavPreferences(null)).toEqual({ hidden: [], hideLocked: false });
    expect(normalizeNavPreferences({ hidden: 'hr' })).toEqual({ hidden: [], hideLocked: false });
  });

  it('remembers that the group of other plans is hidden', () => {
    expect(normalizeNavPreferences({ hidden: [], hideLocked: true }).hideLocked).toBe(true);
    // Choices saved before the option existed keep the group shown.
    expect(normalizeNavPreferences({ hidden: ['hr'] })).toEqual({ hidden: ['hr'], hideLocked: false });
    expect(normalizeNavPreferences({ hideLocked: 'yes' }).hideLocked).toBe(false);
  });
});

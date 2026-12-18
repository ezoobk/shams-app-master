import {
  LayoutDashboard,
  FileText,
  Factory,
  Archive,
  ShoppingBag,
  Wallet,
  BookOpen,
  Package,
  UserCheck,
  BarChart3,
  ShieldCheck,
  UserCog,
  Settings,
  CreditCard,
  Crown,
  Mail,
  Truck,
  Users,
  Building2,
  CalendarCheck,
  Tags,
  LayoutTemplate,
  Hammer,
  Zap,
  Megaphone,
  type LucideIcon,
} from 'lucide-react';
import type { TranslationKey } from '../../i18n/i18nTypes';
import type { NavigationParams, PermissionCheckFn } from '../../context/navigationHelpers';

export interface NavItem {
  /** Top-level tab id passed to navigate(). */
  id: string;
  icon: LucideIcon;
  label: string;
}

export interface NavGroup {
  id: 'main' | 'operations' | 'accounts' | 'resources' | 'system';
  /** Undefined for the first group, which needs no heading. */
  label?: string;
  items: NavItem[];
}

/** A search-palette entry: a page, or a section inside one (opened with params). */
export interface CommandItem extends NavItem {
  key: string;
  params?: NavigationParams;
  /** Name of the page a sub-section lives in, shown as a hint. */
  parentLabel?: string;
}

type Translate = (key: TranslationKey) => string;

interface ItemDef {
  id: string;
  icon: LucideIcon;
  labelKey: TranslationKey;
  permitted: (can: PermissionCheckFn, role?: string) => boolean;
}

const GROUP_DEFS: Array<{ id: NavGroup['id']; labelKey?: TranslationKey; items: ItemDef[] }> = [
  {
    id: 'main',
    items: [{ id: 'dashboard', icon: LayoutDashboard, labelKey: 'nav.dashboard', permitted: (can) => can('dashboard', 'view') }],
  },
  {
    id: 'operations',
    labelKey: 'nav.groupOperations',
    items: [
      {
        id: 'estimates',
        icon: FileText,
        labelKey: 'nav.estimates',
        permitted: (can) => can('estimates', 'view') || can('estimateCategories', 'view') || can('workTemplates', 'view'),
      },
      { id: 'workOrders', icon: Factory, labelKey: 'nav.workOrders', permitted: (can) => can('workOrders', 'view') },
      { id: 'pos', icon: Zap, labelKey: 'nav.pos', permitted: (can) => can('pos', 'view') },
      {
        id: 'invoices',
        icon: Archive,
        labelKey: 'nav.invoices',
        permitted: (can) => can('invoices', 'view') || can('drivers', 'view'),
      },
      { id: 'purchases', icon: ShoppingBag, labelKey: 'nav.purchases', permitted: (can) => can('purchases', 'view') },
      { id: 'publicRequests', icon: Megaphone, labelKey: 'nav.publicRequests', permitted: (can) => can('publicRequests', 'view') },
    ],
  },
  {
    id: 'accounts',
    labelKey: 'nav.groupAccounts',
    items: [
      {
        id: 'customers',
        icon: BookOpen,
        labelKey: 'nav.customers',
        permitted: (can) => can('customers', 'view') || can('suppliers', 'view') || can('payments', 'view'),
      },
      { id: 'payments', icon: Wallet, labelKey: 'nav.payments', permitted: (can) => can('payments', 'view') },
    ],
  },
  {
    id: 'resources',
    labelKey: 'nav.groupResources',
    items: [
      {
        id: 'materials',
        icon: Package,
        labelKey: 'nav.materials',
        permitted: (can) => can('materials', 'view') || can('worksOf', 'view'),
      },
      { id: 'hr', icon: UserCheck, labelKey: 'nav.hr', permitted: (can) => can('hr', 'view') },
      { id: 'reports', icon: BarChart3, labelKey: 'nav.reports', permitted: (can) => can('reports', 'view') },
    ],
  },
  {
    id: 'system',
    labelKey: 'nav.systemAdminSection',
    items: [
      { id: 'superAdmin', icon: Crown, labelKey: 'nav.superAdmin', permitted: (_can, role) => role === 'super_admin' },
      { id: 'auditLog', icon: ShieldCheck, labelKey: 'nav.auditLog', permitted: (can) => can('auditLog', 'view') },
      { id: 'users', icon: UserCog, labelKey: 'nav.users', permitted: (can) => can('users', 'view') },
      { id: 'billing', icon: CreditCard, labelKey: 'nav.billing', permitted: (_can, role) => role === 'admin' },
      { id: 'settings', icon: Settings, labelKey: 'nav.settings', permitted: (can) => can('settings', 'view') },
    ],
  },
];

/** Sections inside pages that people look for by name (letters, drivers, attendance…). */
const SECTION_DEFS: Array<{ key: string; parent: string; icon: LucideIcon; labelKey: TranslationKey; params: NavigationParams }> = [
  { key: 'customers-customers', parent: 'customers', icon: Users, labelKey: 'search.customersList', params: { customersSubTab: 'customers' } },
  { key: 'customers-suppliers', parent: 'customers', icon: Building2, labelKey: 'search.suppliersList', params: { customersSubTab: 'suppliers' } },
  { key: 'invoices-letters', parent: 'invoices', icon: Mail, labelKey: 'search.letters', params: { outboundTab: 'letters' } },
  { key: 'invoices-shipping', parent: 'invoices', icon: Truck, labelKey: 'search.shipping', params: { outboundTab: 'shipping', shippingView: 'orders' } },
  { key: 'invoices-drivers', parent: 'invoices', icon: Truck, labelKey: 'search.drivers', params: { outboundTab: 'shipping', shippingView: 'drivers' } },
  { key: 'hr-attendance', parent: 'hr', icon: CalendarCheck, labelKey: 'search.attendance', params: { hrTab: 'attendance' } },
  { key: 'estimates-categories', parent: 'estimates', icon: Tags, labelKey: 'search.estimateCategories', params: { estimatesSubTab: 'categories' } },
  { key: 'estimates-templates', parent: 'estimates', icon: LayoutTemplate, labelKey: 'search.workTemplates', params: { estimatesSubTab: 'templates' } },
  { key: 'materials-worksOf', parent: 'materials', icon: Hammer, labelKey: 'search.worksOf', params: { materialsSubTab: 'worksOf' } },
];

/** Sidebar groups holding only the pages this user may open. Empty groups are dropped. */
export function buildNavGroups(t: Translate, can: PermissionCheckFn, role?: string): NavGroup[] {
  return GROUP_DEFS.map((group) => ({
    id: group.id,
    label: group.labelKey ? t(group.labelKey) : undefined,
    items: group.items
      .filter((item) => item.permitted(can, role))
      .map((item) => ({ id: item.id, icon: item.icon, label: t(item.labelKey) })),
  })).filter((group) => group.items.length > 0);
}

/** Everything the search palette can open: permitted pages, then their sections. */
export function buildCommandItems(groups: NavGroup[], t: Translate): CommandItem[] {
  const pages = groups.flatMap((g) => g.items);
  const pageById = new Map(pages.map((p) => [p.id, p]));
  const sections: CommandItem[] = SECTION_DEFS.flatMap((s) => {
    const parent = pageById.get(s.parent);
    if (!parent) return [];
    return [{ key: s.key, id: s.parent, icon: s.icon, label: t(s.labelKey), params: s.params, parentLabel: parent.label }];
  });
  return [...pages.map((p) => ({ ...p, key: p.id })), ...sections];
}

/** Folds the Arabic letter variants people type interchangeably, and drops diacritics. */
export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Items whose name (or parent page name) contains every word of the query. */
export function filterCommandItems(items: CommandItem[], query: string): CommandItem[] {
  const words = normalizeSearchText(query).split(' ').filter(Boolean);
  if (words.length === 0) return items;
  return items.filter((item) => {
    const haystack = normalizeSearchText(`${item.label} ${item.parentLabel ?? ''}`);
    return words.every((w) => haystack.includes(w));
  });
}

/** Translation key for the role line under the signed-in user's name. */
export function roleLabelKey(role?: string): 'role.superAdmin' | 'role.admin' | 'role.user' {
  if (role === 'super_admin') return 'role.superAdmin';
  if (role === 'admin') return 'role.admin';
  return 'role.user';
}

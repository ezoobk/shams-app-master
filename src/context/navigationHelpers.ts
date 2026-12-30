export interface WorkOrdersNavFilter {
  mfgStatus?: string;
  saleStatus?: string;
  shippingStatus?: string;
}

export type AccountsSubTab = 'overview' | 'customers' | 'suppliers' | 'accounts';

export interface NavigationParams {
  outboundTab?: string;
  outboundFilterType?: string;
  workOrdersFilter?: WorkOrdersNavFilter;
  hrTab?: string;
  hrAttendanceStatusFilter?: string;
  purchasesSubTab?: 'invoices';
  supplierFilter?: string;
  /** Sub-tab of the Accounts page (tab id stays `customers` so saved links and permissions keep working). */
  customersSubTab?: AccountsSubTab;
  /** Inside Outbound → transport orders: the orders list or the drivers directory. */
  shippingView?: 'orders' | 'drivers';
  /** Outbound invoices archive limited to one customer (by id, or by name for invoices without an id). */
  customerFilter?: { id: string; name: string };
  estimatesSubTab?: EstimatesSubTab;
  lettersCreate?: boolean;
  /** Work Orders page: products from estimates, or open work orders. */
  workOrdersSection?: 'products' | 'open';
  /** Work Orders page: open the "new order" choice on arrival. */
  workOrdersCreate?: boolean;
  /** Work Orders page: the open work order shown in the editor (kept across the print preview). */
  openWorkOrderId?: string;
  /** Subscription page: the plan already chosen on arrival (from a locked page). */
  billingPlan?: string;
  /** Public purchase requests: open the form filled with this (from the stock shortages). */
  purchaseRequest?: { item: string; quantity: number; unit: string };
}

export type EstimatesSubTab = 'estimates' | 'categories' | 'sections';

/** The Estimates sub-tab to show: the one asked for if this user may open it, else the first one they may. */
export function resolveEstimatesSubTab(requested: EstimatesSubTab | undefined, hasPermission: PermissionCheckFn): EstimatesSubTab {
  const allowed: Record<EstimatesSubTab, boolean> = {
    estimates: hasPermission('estimates', 'view'),
    categories: hasPermission('estimateCategories', 'view'),
    sections: hasPermission('worksOf', 'view'),
  };
  // Old links may still ask for the removed work templates tab; they land on the first allowed tab.
  if (requested && allowed[requested]) return requested;
  return (['estimates', 'categories', 'sections'] as const).find((t) => allowed[t]) ?? 'estimates';
}

export interface NavigationHistoryState {
  tab: string;
  params: NavigationParams;
  depth: number;
  userId?: string;
}

export interface HistoryAdapter {
  readonly state: unknown;
  pushState: (data: unknown, unused: string) => void;
  replaceState: (data: unknown, unused: string) => void;
  back: () => void;
}

export type PermissionCheckFn = (resource: string, action: string) => boolean;

const FALLBACK_TAB_ORDER = [
  'dashboard',
  'workOrders',
  'estimates',
  'pos',
  'invoices',
  'purchases',
  'customers',
  'materials',
  'inventory',
  'reports',
  'settings',
] as const;

const LEGACY_TAB_MAP: Record<string, { tab: string; extra: Partial<NavigationParams> }> = {
  suppliers: { tab: 'customers', extra: { customersSubTab: 'suppliers' } },
  drivers: { tab: 'invoices', extra: { outboundTab: 'shipping', shippingView: 'drivers' } },
  accounts: { tab: 'customers', extra: {} },
  estimateCategories: { tab: 'estimates', extra: { estimatesSubTab: 'categories' } },
  workTemplates: { tab: 'estimates', extra: {} },
  worksOf: { tab: 'estimates', extra: { estimatesSubTab: 'sections' } },
};

export function sanitizeNavigationParams(params?: NavigationParams): NavigationParams {
  if (!params) return {};
  const next: NavigationParams = {};
  if (params.outboundTab !== undefined) next.outboundTab = params.outboundTab;
  if (params.outboundFilterType !== undefined) next.outboundFilterType = params.outboundFilterType;
  if (params.hrTab !== undefined) next.hrTab = params.hrTab;
  if (params.hrAttendanceStatusFilter !== undefined) {
    next.hrAttendanceStatusFilter = params.hrAttendanceStatusFilter;
  }
  if (params.purchasesSubTab === 'invoices') next.purchasesSubTab = params.purchasesSubTab;
  if (params.supplierFilter !== undefined) next.supplierFilter = params.supplierFilter;
  if (
    params.customersSubTab === 'overview' ||
    params.customersSubTab === 'customers' ||
    params.customersSubTab === 'suppliers' ||
    params.customersSubTab === 'accounts'
  ) {
    next.customersSubTab = params.customersSubTab;
  }
  if (params.shippingView === 'orders' || params.shippingView === 'drivers') next.shippingView = params.shippingView;
  if (params.customerFilter && typeof params.customerFilter.name === 'string') {
    next.customerFilter = { id: String(params.customerFilter.id ?? ''), name: params.customerFilter.name };
  }
  if (params.estimatesSubTab !== undefined) next.estimatesSubTab = params.estimatesSubTab;
  if (params.lettersCreate !== undefined) next.lettersCreate = params.lettersCreate;
  if (params.workOrdersSection === 'products' || params.workOrdersSection === 'open') {
    next.workOrdersSection = params.workOrdersSection;
  }
  if (params.workOrdersCreate === true) next.workOrdersCreate = true;
  if (typeof params.openWorkOrderId === 'string' && params.openWorkOrderId) next.openWorkOrderId = params.openWorkOrderId;
  if (typeof params.billingPlan === 'string' && params.billingPlan) next.billingPlan = params.billingPlan;
  if (params.purchaseRequest && typeof params.purchaseRequest.item === 'string') {
    const { item, quantity, unit } = params.purchaseRequest;
    next.purchaseRequest = { item, quantity: Number(quantity) || 0, unit: String(unit ?? '') };
  }
  if (params.workOrdersFilter) {
    const wo: WorkOrdersNavFilter = {};
    if (params.workOrdersFilter.mfgStatus !== undefined) wo.mfgStatus = params.workOrdersFilter.mfgStatus;
    if (params.workOrdersFilter.saleStatus !== undefined) wo.saleStatus = params.workOrdersFilter.saleStatus;
    if (params.workOrdersFilter.shippingStatus !== undefined) {
      wo.shippingStatus = params.workOrdersFilter.shippingStatus;
    }
    if (Object.keys(wo).length > 0) next.workOrdersFilter = wo;
  }
  return next;
}

export function normalizeNavigationTarget(
  tab: string,
  params?: NavigationParams
): { tab: string; params: NavigationParams } {
  // Older saved states: suppliers lived under Purchases and drivers under Customers.
  const rawSub = (params as { purchasesSubTab?: string; customersSubTab?: string } | undefined) ?? {};
  if (tab === 'purchases' && rawSub.purchasesSubTab === 'suppliers') return normalizeNavigationTarget('suppliers');
  if (tab === 'customers' && rawSub.customersSubTab === 'drivers') return normalizeNavigationTarget('drivers');
  const cleanParams = sanitizeNavigationParams(params);
  const legacy = LEGACY_TAB_MAP[tab];
  if (legacy) {
    return { tab: legacy.tab, params: { ...legacy.extra, ...cleanParams } };
  }
  return { tab, params: cleanParams };
}

export function areNavParamsEqual(a: NavigationParams, b: NavigationParams): boolean {
  if (
    a.outboundTab !== b.outboundTab ||
    a.outboundFilterType !== b.outboundFilterType ||
    a.hrTab !== b.hrTab ||
    a.hrAttendanceStatusFilter !== b.hrAttendanceStatusFilter ||
    a.purchasesSubTab !== b.purchasesSubTab ||
    a.supplierFilter !== b.supplierFilter ||
    a.customersSubTab !== b.customersSubTab ||
    a.shippingView !== b.shippingView ||
    a.customerFilter?.id !== b.customerFilter?.id ||
    a.customerFilter?.name !== b.customerFilter?.name ||
    a.estimatesSubTab !== b.estimatesSubTab ||
    a.lettersCreate !== b.lettersCreate ||
    a.workOrdersSection !== b.workOrdersSection ||
    a.workOrdersCreate !== b.workOrdersCreate ||
    a.openWorkOrderId !== b.openWorkOrderId ||
    a.billingPlan !== b.billingPlan ||
    a.purchaseRequest?.item !== b.purchaseRequest?.item ||
    a.purchaseRequest?.quantity !== b.purchaseRequest?.quantity ||
    a.purchaseRequest?.unit !== b.purchaseRequest?.unit
  ) {
    return false;
  }
  const woA = a.workOrdersFilter;
  const woB = b.workOrdersFilter;
  if (!woA && !woB) return true;
  if (!woA || !woB) return false;
  return (
    woA.mfgStatus === woB.mfgStatus &&
    woA.saleStatus === woB.saleStatus &&
    woA.shippingStatus === woB.shippingStatus
  );
}

export function isSameNavigationTarget(
  current: { tab: string; params: NavigationParams },
  next: { tab: string; params: NavigationParams }
): boolean {
  return current.tab === next.tab && areNavParamsEqual(current.params, next.params);
}

export function isTabPermittedForNavigation(
  tab: string,
  hasPermission: PermissionCheckFn,
  hrFeatureAllowed: boolean
): boolean {
  if (tab === 'purchases') return hasPermission('purchases', 'view');
  if (tab === 'customers') {
    return hasPermission('customers', 'view') || hasPermission('suppliers', 'view') || hasPermission('payments', 'view');
  }
  if (tab === 'invoices') return hasPermission('invoices', 'view') || hasPermission('drivers', 'view');
  if (tab === 'estimates') {
    return (
      hasPermission('estimates', 'view') ||
      hasPermission('estimateCategories', 'view') ||
      hasPermission('worksOf', 'view')
    );
  }
  if (tab === 'hr') return hasPermission('hr', 'view') && hrFeatureAllowed;
  return hasPermission(tab, 'view');
}

export function resolvePermittedTab(
  requestedTab: string,
  hasPermission: PermissionCheckFn,
  hrFeatureAllowed: boolean,
  fallbackTab = 'dashboard'
): string {
  if (isTabPermittedForNavigation(requestedTab, hasPermission, hrFeatureAllowed)) return requestedTab;
  if (isTabPermittedForNavigation(fallbackTab, hasPermission, hrFeatureAllowed)) return fallbackTab;
  for (const candidate of FALLBACK_TAB_ORDER) {
    if (isTabPermittedForNavigation(candidate, hasPermission, hrFeatureAllowed)) return candidate;
  }
  return fallbackTab;
}

export function parseHistoryState(raw: unknown): NavigationHistoryState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.tab !== 'string' || !obj.tab) return null;
  const rawParams =
    obj.params && typeof obj.params === 'object' ? (obj.params as NavigationParams) : undefined;
  const depth = typeof obj.depth === 'number' && obj.depth >= 0 ? obj.depth : 0;
  const userId = typeof obj.userId === 'string' ? obj.userId : undefined;
  const normalized = normalizeNavigationTarget(obj.tab, rawParams);
  return {
    tab: normalized.tab,
    params: normalized.params,
    depth,
    ...(userId ? { userId } : {}),
  };
}

export function buildInitialHistoryState(
  rawState: unknown,
  hasPermission: PermissionCheckFn,
  hrFeatureAllowed: boolean,
  userId?: string
): NavigationHistoryState {
  const parsed = parseHistoryState(rawState);
  if (parsed && (!userId || !parsed.userId || parsed.userId === userId)) {
    const safeTab = resolvePermittedTab(parsed.tab, hasPermission, hrFeatureAllowed);
    return {
      tab: safeTab,
      params: safeTab === parsed.tab ? parsed.params : {},
      depth: parsed.depth,
      ...(userId ? { userId } : {}),
    };
  }
  return {
    tab: resolvePermittedTab('dashboard', hasPermission, hrFeatureAllowed),
    params: {},
    depth: 0,
    ...(userId ? { userId } : {}),
  };
}

export function computeNavigateState(
  current: NavigationHistoryState,
  targetTab: string,
  targetParams?: NavigationParams,
  userId?: string
): { state: NavigationHistoryState; changed: boolean } {
  const normalized = normalizeNavigationTarget(targetTab, targetParams);
  if (isSameNavigationTarget(current, normalized)) {
    return { state: current, changed: false };
  }
  return {
    state: {
      tab: normalized.tab,
      params: normalized.params,
      depth: current.depth + 1,
      ...(userId ? { userId } : {}),
    },
    changed: true,
  };
}

export function computePopStateTransition(
  rawEventState: unknown,
  hasPermission: PermissionCheckFn,
  hrFeatureAllowed: boolean,
  userId?: string
): { state: NavigationHistoryState; fellBack: boolean } {
  const parsed = parseHistoryState(rawEventState);
  if (!parsed || (userId && parsed.userId && parsed.userId !== userId)) {
    return {
      state: {
        tab: resolvePermittedTab('dashboard', hasPermission, hrFeatureAllowed),
        params: {},
        depth: 0,
        ...(userId ? { userId } : {}),
      },
      fellBack: true,
    };
  }
  const permittedTab = resolvePermittedTab(parsed.tab, hasPermission, hrFeatureAllowed);
  const fellBack = permittedTab !== parsed.tab;
  return {
    state: {
      tab: permittedTab,
      params: fellBack ? {} : parsed.params,
      depth: fellBack ? 0 : parsed.depth,
      ...(userId ? { userId } : {}),
    },
    fellBack,
  };
}

/** Drops the page the browser saved, so the next sign-in opens on the dashboard and not the last page. */
export function forgetSavedNavigation(
  history: Pick<History, 'replaceState'> | null = typeof window !== 'undefined' ? window.history : null
): void {
  history?.replaceState(null, '');
}

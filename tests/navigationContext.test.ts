import { describe, it, expect, vi } from 'vitest';
import {
  buildInitialHistoryState,
  computeNavigateState,
  computePopStateTransition,
  normalizeNavigationTarget,
  resolvePermittedTab,
  type NavigationHistoryState,
  type PermissionCheckFn,
} from '../src/context/NavigationContext';

const allowAll: PermissionCheckFn = () => true;

interface MockHistoryEntry {
  state: unknown;
  urlPassed: string | undefined;
}

function createMockHistory(initialPathname = '/app/index.html') {
  const stack: MockHistoryEntry[] = [{ state: null, urlPassed: undefined }];
  let cursor = 0;
  let currentPathname = initialPathname;

  const pushState = vi.fn((data: unknown, _unused: string, url?: string) => {
    if (url !== undefined) currentPathname = url;
    stack.splice(cursor + 1);
    stack.push({ state: data, urlPassed: url });
    cursor = stack.length - 1;
  });

  const replaceState = vi.fn((data: unknown, _unused: string, url?: string) => {
    if (url !== undefined) currentPathname = url;
    stack[cursor] = { state: data, urlPassed: url };
  });

  const back = vi.fn(() => {
    if (cursor > 0) cursor -= 1;
  });

  return {
    get state() {
      return stack[cursor]?.state ?? null;
    },
    get pathname() {
      return currentPathname;
    },
    get stackLength() {
      return stack.length;
    },
    pushState,
    replaceState,
    back,
  };
}

describe('NavigationContext pure helpers & history transitions', () => {
  it('sets navParams on navigate(tab, params) and preserves pathname invariant', () => {
    const mockHistory = createMockHistory('/electron/index.html');
    let current = buildInitialHistoryState(mockHistory.state, allowAll, true, 'user-1');
    mockHistory.replaceState(current, '');

    const res = computeNavigateState(
      current,
      'workOrders',
      {
        workOrdersFilter: {
          mfgStatus: 'جاهز',
          saleStatus: 'مباع',
          shippingStatus: 'غير منقولة',
        },
      },
      'user-1'
    );

    expect(res.changed).toBe(true);
    current = res.state;
    mockHistory.pushState(current, '');

    expect(current.tab).toBe('workOrders');
    expect(current.params.workOrdersFilter).toEqual({
      mfgStatus: 'جاهز',
      saleStatus: 'مباع',
      shippingStatus: 'غير منقولة',
    });
    expect(current.depth).toBe(1);
    // pushState must be called with 2 arguments only (never passing a URL/path)
    expect(mockHistory.pushState).toHaveBeenCalledWith(current, '');
    expect(mockHistory.pushState.mock.calls[0]?.[2]).toBeUndefined();
    expect(mockHistory.pathname).toBe('/electron/index.html');
  });

  it('clears navParams when navigating to a plain tab (sidebar click)', () => {
    const initial: NavigationHistoryState = {
      tab: 'hr',
      params: { hrTab: 'attendance', hrAttendanceStatusFilter: 'late' },
      depth: 1,
      userId: 'user-1',
    };

    const next = computeNavigateState(initial, 'invoices', undefined, 'user-1');
    expect(next.changed).toBe(true);
    expect(next.state.tab).toBe('invoices');
    expect(next.state.params).toEqual({});
    expect(next.state.depth).toBe(2);

    // Clicking the same plain tab from a parametrized state clears navParams too
    const clearSameTab = computeNavigateState(initial, 'hr', undefined, 'user-1');
    expect(clearSameTab.changed).toBe(true);
    expect(clearSameTab.state.tab).toBe('hr');
    expect(clearSameTab.state.params).toEqual({});
  });

  it('prevents pushing duplicate consecutive history entries for identical targets', () => {
    const mockHistory = createMockHistory('/index.html');
    const state: NavigationHistoryState = {
      tab: 'invoices',
      params: { outboundTab: 'invoices', outboundFilterType: 'نهائية' },
      depth: 1,
      userId: 'user-1',
    };
    mockHistory.replaceState(state, '');

    const dup = computeNavigateState(
      state,
      'invoices',
      { outboundTab: 'invoices', outboundFilterType: 'نهائية' },
      'user-1'
    );
    expect(dup.changed).toBe(false);
    expect(dup.state).toBe(state);
    expect(mockHistory.pushState).not.toHaveBeenCalled();

    const plainState: NavigationHistoryState = {
      tab: 'dashboard',
      params: {},
      depth: 0,
    };
    const plainDup = computeNavigateState(plainState, 'dashboard');
    expect(plainDup.changed).toBe(false);
  });

  it('restores state on popstate without triggering a new pushState', () => {
    const mockHistory = createMockHistory('/app');
    let state = buildInitialHistoryState(null, allowAll, true, 'u1');
    mockHistory.replaceState(state, '');

    const step1 = computeNavigateState(
      state,
      'invoices',
      { outboundTab: 'letters', lettersCreate: true },
      'u1'
    );
    state = step1.state;
    mockHistory.pushState(state, '');
    const pushCountBeforeBack = mockHistory.pushState.mock.calls.length;

    // Simulate browser Back -> popstate receives previous entry
    mockHistory.back();
    const popped = computePopStateTransition(mockHistory.state, allowAll, true, 'u1');

    expect(popped.fellBack).toBe(false);
    expect(popped.state.tab).toBe('dashboard');
    expect(popped.state.params).toEqual({});
    expect(popped.state.depth).toBe(0);
    // Handler must NOT pushState on popstate
    expect(mockHistory.pushState.mock.calls.length).toBe(pushCountBeforeBack);
    expect(mockHistory.pathname).toBe('/app');
  });

  it('falls back safely on popstate when permissions or plan revoke the restored tab', () => {
    const noHrPerm: PermissionCheckFn = (resource) => resource !== 'hr' && resource !== 'users';

    const hrPop = computePopStateTransition(
      { tab: 'hr', params: { hrTab: 'payroll' }, depth: 2, userId: 'u1' },
      allowAll,
      false, // hr feature locked by plan
      'u1'
    );
    expect(hrPop.fellBack).toBe(true);
    expect(hrPop.state.tab).toBe('dashboard');
    expect(hrPop.state.params).toEqual({});
    expect(hrPop.state.depth).toBe(0);

    const revokedPermPop = computePopStateTransition(
      { tab: 'users', params: {}, depth: 1, userId: 'u1' },
      noHrPerm,
      true,
      'u1'
    );
    expect(revokedPermPop.fellBack).toBe(true);
    expect(revokedPermPop.state.tab).toBe('dashboard');

    // If dashboard is also restricted, pick the first permitted tab
    const onlyWorkOrdersPerm: PermissionCheckFn = (r) => r === 'workOrders';
    expect(resolvePermittedTab('hr', onlyWorkOrdersPerm, false)).toBe('workOrders');
  });

  it('resets stale history state belonging to another user session after logout', () => {
    const staleUserAState: NavigationHistoryState = {
      tab: 'settings',
      params: {},
      depth: 3,
      userId: 'user-A',
    };

    const userBInitial = buildInitialHistoryState(staleUserAState, allowAll, true, 'user-B');
    expect(userBInitial.tab).toBe('dashboard');
    expect(userBInitial.params).toEqual({});
    expect(userBInitial.depth).toBe(0);
    expect(userBInitial.userId).toBe('user-B');
  });

  it('normalizes legacy tab aliases into sub-tab params', () => {
    expect(normalizeNavigationTarget('suppliers')).toEqual({
      tab: 'customers',
      params: { customersSubTab: 'suppliers' },
    });
    expect(normalizeNavigationTarget('drivers')).toEqual({
      tab: 'invoices',
      params: { outboundTab: 'shipping', shippingView: 'drivers' },
    });
    // Saved states from before suppliers moved to Accounts and drivers moved to transport orders
    expect(normalizeNavigationTarget('purchases', { purchasesSubTab: 'suppliers' } as never)).toEqual({
      tab: 'customers',
      params: { customersSubTab: 'suppliers' },
    });
    expect(normalizeNavigationTarget('customers', { customersSubTab: 'drivers' } as never)).toEqual({
      tab: 'invoices',
      params: { outboundTab: 'shipping', shippingView: 'drivers' },
    });
    expect(normalizeNavigationTarget('estimateCategories')).toEqual({
      tab: 'estimates',
      params: { estimatesSubTab: 'categories' },
    });
    expect(normalizeNavigationTarget('worksOf')).toEqual({
      tab: 'estimates',
      params: { estimatesSubTab: 'sections' },
    });
    // The work templates page was removed; old links open the estimates page.
    expect(normalizeNavigationTarget('workTemplates')).toEqual({ tab: 'estimates', params: {} });
  });
});

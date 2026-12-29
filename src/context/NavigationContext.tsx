import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { useSubscription } from './SubscriptionContext';
import {
  areNavParamsEqual,
  buildInitialHistoryState,
  computeNavigateState,
  computePopStateTransition,
  isTabPermittedForNavigation,
  resolvePermittedTab,
  sanitizeNavigationParams,
  type HistoryAdapter,
  type NavigationHistoryState,
  type NavigationParams,
} from './navigationHelpers';

export * from './navigationHelpers';

interface NavigationContextType {
  activeTab: string;
  navParams: NavigationParams;
  navSeq: number;
  navigate: (tab: string, params?: NavigationParams) => void;
  clearNavParams: () => void;
  updateNavParams: (partial: Partial<NavigationParams>) => void;
  goBack: () => void;
  canGoBack: boolean;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

function getBrowserHistory(): HistoryAdapter | null {
  if (typeof window === 'undefined' || !window.history) return null;
  return window.history;
}

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, hasPermission } = useAuth();
  const { hasFeature, isLoading: subLoading } = useSubscription();
  // The company admin may open a page the plan lacks: it explains the module and its price.
  const isCompanyAdmin = currentUser?.role === 'admin';
  const hrFeatureAllowed = subLoading || isCompanyAdmin || hasFeature('attendance');
  const userId = currentUser?.id;

  const [navState, setNavState] = useState<NavigationHistoryState>(() =>
    buildInitialHistoryState(getBrowserHistory()?.state, hasPermission, hrFeatureAllowed, userId)
  );
  const [navSeq, setNavSeq] = useState<number>(0);

  const navStateRef = useRef<NavigationHistoryState>(navState);
  navStateRef.current = navState;
  const prevUserIdRef = useRef<string | undefined>(userId);

  const applyResetState = useCallback(
    (allowedHr: boolean, uid?: string) => {
      const next: NavigationHistoryState = {
        tab: resolvePermittedTab('dashboard', hasPermission, allowedHr),
        params: {},
        depth: 0,
        ...(uid ? { userId: uid } : {}),
      };
      navStateRef.current = next;
      setNavState(next);
      setNavSeq((s) => s + 1);
      getBrowserHistory()?.replaceState(next, '');
    },
    [hasPermission]
  );

  // Sync initial history entry in place without pushing or touching pathname
  useEffect(() => {
    getBrowserHistory()?.replaceState(navStateRef.current, '');
  }, []);

  // Reset history state when active user session changes
  useEffect(() => {
    if (prevUserIdRef.current === userId) return;
    prevUserIdRef.current = userId;
    applyResetState(hrFeatureAllowed, userId);
  }, [userId, hrFeatureAllowed, applyResetState]);

  // Redirect to permitted fallback once subscription resolves
  useEffect(() => {
    if (subLoading) return;
    const hrAllowed = isCompanyAdmin || hasFeature('attendance');
    if (isTabPermittedForNavigation(navStateRef.current.tab, hasPermission, hrAllowed)) return;
    applyResetState(hrAllowed, userId);
  }, [subLoading, hasFeature, isCompanyAdmin, hasPermission, userId, applyResetState]);

  // Sync browser Back/Forward via React state only (never pushState on popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = (event: PopStateEvent) => {
      const hrAllowed = subLoading || isCompanyAdmin || hasFeature('attendance');
      const { state: restored, fellBack } = computePopStateTransition(
        event.state,
        hasPermission,
        hrAllowed,
        userId
      );
      navStateRef.current = restored;
      setNavState(restored);
      setNavSeq((s) => s + 1);
      if (fellBack) {
        getBrowserHistory()?.replaceState(restored, '');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [hasPermission, hasFeature, isCompanyAdmin, subLoading, userId]);

  const navigate = useCallback(
    (tab: string, params?: NavigationParams) => {
      const { state: nextState, changed } = computeNavigateState(
        navStateRef.current,
        tab,
        params,
        userId
      );
      if (!changed) return;
      navStateRef.current = nextState;
      setNavState(nextState);
      setNavSeq((s) => s + 1);
      getBrowserHistory()?.pushState(nextState, '');
    },
    [userId]
  );

  const clearNavParams = useCallback(() => {
    const current = navStateRef.current;
    if (Object.keys(current.params).length === 0) return;
    const nextState: NavigationHistoryState = { ...current, params: {} };
    navStateRef.current = nextState;
    setNavState(nextState);
    getBrowserHistory()?.replaceState(nextState, '');
  }, []);

  const updateNavParams = useCallback((partial: Partial<NavigationParams>) => {
    const current = navStateRef.current;
    const merged = sanitizeNavigationParams({ ...current.params, ...partial });
    if (areNavParamsEqual(current.params, merged)) return;
    const nextState: NavigationHistoryState = { ...current, params: merged };
    navStateRef.current = nextState;
    setNavState(nextState);
    getBrowserHistory()?.replaceState(nextState, '');
  }, []);

  const goBack = useCallback(() => {
    if (navStateRef.current.depth <= 0) return;
    getBrowserHistory()?.back();
  }, []);

  const value = useMemo<NavigationContextType>(
    () => ({
      activeTab: navState.tab,
      navParams: navState.params,
      navSeq,
      navigate,
      clearNavParams,
      updateNavParams,
      goBack,
      canGoBack: navState.depth > 0,
    }),
    [navState, navSeq, navigate, clearNavParams, updateNavParams, goBack]
  );

  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
};

export function useNavigation(): NavigationContextType {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error('useNavigation must be used within NavigationProvider');
  }
  return ctx;
}

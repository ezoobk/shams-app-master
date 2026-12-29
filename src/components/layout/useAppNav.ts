import { useCallback, useMemo } from 'react';
import { useI18n } from '../../context/I18nContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useNavigation } from '../../context/NavigationContext';
import type { NavigationParams, PermissionCheckFn } from '../../context/navigationHelpers';
import { resolveViewFeature } from '../../config/featureMap';
import { arrangeNavGroups, buildCommandItems, buildNavGroups } from './navItems';
import { useNavPreferences } from './useNavPreferences';

export interface AppNavOptions {
  hasPermission: PermissionCheckFn;
  role?: string;
  /** Tenant + user id, keying the user's own menu choices; null before sign-in. */
  userKey: string | null;
  /** HR data is refetched whenever the HR page is opened from the menu. */
  onRefreshHr: () => void;
}

/**
 * Navigation shared by the sidebar and the search palette: which pages this user sees, which are
 * locked by the plan, and how opening one behaves.
 */
export function useAppNav({ hasPermission, role, userKey, onRefreshHr }: AppNavOptions) {
  const { t } = useI18n();
  const { activeTab, navigate } = useNavigation();
  const { hasFeature, isLoading: subLoading } = useSubscription();

  const { hidden, hideLocked, save: savePreferences } = useNavPreferences(userKey);

  const lockedFeatureFor = useCallback(
    (tabId: string): string | null => {
      const feature = resolveViewFeature(tabId);
      return feature && !subLoading && !hasFeature(feature) ? feature : null;
    },
    [hasFeature, subLoading]
  );

  const permitted = useMemo(() => buildNavGroups(t, hasPermission, role), [t, hasPermission, role]);
  const { visible: groups, available, locked } = useMemo(
    () => arrangeNavGroups(permitted, lockedFeatureFor, hidden, role === 'admin'),
    [permitted, lockedFeatureFor, hidden, role]
  );
  // Search finds every page the user can open, including the ones they hid from the menu.
  const commands = useMemo(() => buildCommandItems(available, t, hasPermission), [available, t, hasPermission]);

  /** Opens a page. One the plan lacks opens on what it does and what it costs (PlanLockedScreen). */
  const openTab = useCallback(
    (tabId: string, params?: NavigationParams) => {
      if (tabId === 'hr' && !lockedFeatureFor(tabId)) onRefreshHr();
      navigate(tabId, params);
      window.scrollTo(0, 0);
    },
    [lockedFeatureFor, navigate, onRefreshHr]
  );

  return { activeTab, groups, available, locked, hidden, hideLocked, savePreferences, commands, openTab };
}

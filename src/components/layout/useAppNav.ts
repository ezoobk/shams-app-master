import { useCallback, useMemo } from 'react';
import { useI18n } from '../../context/I18nContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useToast } from '../../context/ToastContext';
import { useNavigation } from '../../context/NavigationContext';
import type { NavigationParams, PermissionCheckFn } from '../../context/navigationHelpers';
import { featureLockedMessageAr, resolveViewFeature } from '../../config/featureMap';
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
  const toast = useToast();

  const { hidden, save: saveHidden } = useNavPreferences(userKey);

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

  /** Opens a page; returns false when the plan blocks it (a toast explains why). */
  const openTab = useCallback(
    (tabId: string, params?: NavigationParams): boolean => {
      const locked = lockedFeatureFor(tabId);
      if (locked) {
        toast.warning(featureLockedMessageAr(locked));
        return false;
      }
      if (tabId === 'hr') onRefreshHr();
      navigate(tabId, params);
      window.scrollTo(0, 0);
      return true;
    },
    [lockedFeatureFor, navigate, onRefreshHr, toast]
  );

  return { activeTab, groups, available, locked, hidden, saveHidden, commands, openTab };
}

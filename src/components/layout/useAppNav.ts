import { useCallback, useMemo } from 'react';
import { useI18n } from '../../context/I18nContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useToast } from '../../context/ToastContext';
import { useNavigation } from '../../context/NavigationContext';
import type { NavigationParams, PermissionCheckFn } from '../../context/navigationHelpers';
import { featureLockedMessageAr, FEATURE_MIN_PLAN, isFeatureKey, resolveViewFeature } from '../../config/featureMap';
import { buildCommandItems, buildNavGroups } from './navItems';

export interface AppNavOptions {
  hasPermission: PermissionCheckFn;
  role?: string;
  /** HR data is refetched whenever the HR page is opened from the menu. */
  onRefreshHr: () => void;
}

/**
 * Navigation shared by the sidebar and the search palette: which pages this user sees, which are
 * locked by the plan, and how opening one behaves.
 */
export function useAppNav({ hasPermission, role, onRefreshHr }: AppNavOptions) {
  const { t } = useI18n();
  const { activeTab, navigate } = useNavigation();
  const { hasFeature, isLoading: subLoading } = useSubscription();
  const toast = useToast();

  const groups = useMemo(() => buildNavGroups(t, hasPermission, role), [t, hasPermission, role]);
  const commands = useMemo(() => buildCommandItems(groups, t), [groups, t]);

  const lockedFeatureFor = useCallback(
    (tabId: string): string | null => {
      const feature = resolveViewFeature(tabId);
      return feature && !subLoading && !hasFeature(feature) ? feature : null;
    },
    [hasFeature, subLoading]
  );

  const minPlanFor = useCallback((feature: string | null) => {
    return feature && isFeatureKey(feature) ? FEATURE_MIN_PLAN[feature] : undefined;
  }, []);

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

  return { activeTab, groups, commands, lockedFeatureFor, minPlanFor, openTab };
}

import React from 'react';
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
  LogOut,
  X,
  Lock,
  CreditCard,
  Crown,
  Globe,
} from 'lucide-react';
import { LANGUAGE_SWITCHER_ENABLED, useI18n } from '../../context/I18nContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { resolveHeaderBrandName } from '../../context/authSessionHelpers';
import { useToast } from '../../context/ToastContext';
import { useNavigation } from '../../context/NavigationContext';
import { TenantBrandBadge } from '../ui/TenantBrandBadge';
import { featureLockedMessageAr, FEATURE_MIN_PLAN, isFeatureKey, resolveViewFeature } from '../../config/featureMap';

export interface AppSidebarProps {
  isSidebarOpen: boolean;
  setIsSidebarOpen: (val: boolean) => void;
  currentUser: { displayName: string; role?: string };
  logout: () => void;
  hasPermission: (resource: string, action: string) => boolean;
  getNewCount: (tabId: string) => number;
  onRefreshHr: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isSidebarOpen,
  setIsSidebarOpen,
  currentUser,
  logout,
  hasPermission,
  getNewCount,
  onRefreshHr,
}) => {
  const { activeTab, navigate } = useNavigation();
  const { language, isRtl, toggleLanguage, t } = useI18n();
  const { hasFeature, isLoading: subLoading } = useSubscription();
  const { appSettings } = useSettings();
  const { currentUser: authUser, tenantProfile } = useAuth();
  const toast = useToast();
  const lockedFeatureFor = (viewId: string): string | null => {
    const feature = resolveViewFeature(viewId);
    return feature && !subLoading && !hasFeature(feature) ? feature : null;
  };
  const brandLogo = appSettings?.logoBase64 || null;
  const brandName = resolveHeaderBrandName({
    currentUser: authUser,
    tenantProfile,
    companyNameAr: appSettings?.companyNameAr,
    fallbackTitle: t('app.title'),
  });

  const operationalItems = [
    { id: 'dashboard', icon: LayoutDashboard, label: t('nav.dashboard'), permitted: hasPermission('dashboard', 'view') },
    {
      id: 'estimates',
      icon: FileText,
      label: t('nav.estimates'),
      permitted: hasPermission('estimates', 'view') || hasPermission('estimateCategories', 'view'),
    },
    { id: 'workOrders', icon: Factory, label: t('nav.workOrders'), permitted: hasPermission('workOrders', 'view') },
    {
      id: 'invoices',
      icon: Archive,
      label: t('nav.invoices'),
      permitted: hasPermission('invoices', 'view') || hasPermission('drivers', 'view'),
    },
    {
      id: 'purchases',
      icon: ShoppingBag,
      label: t('nav.purchases'),
      permitted: hasPermission('purchases', 'view'),
    },
    {
      id: 'customers',
      icon: BookOpen,
      label: t('nav.customers'),
      permitted: hasPermission('customers', 'view') || hasPermission('suppliers', 'view') || hasPermission('payments', 'view'),
    },
    { id: 'payments', icon: Wallet, label: t('nav.payments'), permitted: hasPermission('payments', 'view') },
    {
      id: 'materials',
      icon: Package,
      label: t('nav.materials'),
      permitted: hasPermission('materials', 'view') || hasPermission('worksOf', 'view'),
    },
    { id: 'hr', icon: UserCheck, label: t('nav.hr'), permitted: hasPermission('hr', 'view') },
    { id: 'reports', icon: BarChart3, label: t('nav.reports'), permitted: hasPermission('reports', 'view') },
  ].filter((item) => item.permitted);

  const adminItems = [
    { id: 'superAdmin', icon: Crown, label: t('nav.superAdmin'), permitted: currentUser.role === 'super_admin' },
    { id: 'auditLog', icon: ShieldCheck, label: t('nav.auditLog'), permitted: hasPermission('auditLog', 'view') },
    { id: 'users', icon: UserCog, label: t('nav.users'), permitted: hasPermission('users', 'view') },
    { id: 'billing', icon: CreditCard, label: t('nav.billing'), permitted: currentUser.role === 'admin' },
    { id: 'settings', icon: Settings, label: t('nav.settings'), permitted: hasPermission('settings', 'view') },
  ].filter((item) => item.permitted);

  const sidePositionClass = `start-0 ${
    isSidebarOpen ? 'translate-x-0' : isRtl ? 'translate-x-full' : '-translate-x-full'
  }`;

  return (
    <>
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="md:hidden fixed inset-0 bg-black/60 z-40" onClick={() => setIsSidebarOpen(false)} />
      )}

      {/* Sidebar Aside */}
      <aside
        className={`w-64 max-w-[85vw] bg-slate-900 text-slate-300 flex flex-col shadow-2xl z-50 fixed h-full top-0 transform transition-transform duration-300 md:translate-x-0 ${sidePositionClass}`}
      >
        <div className="p-6 bg-slate-950/50 flex justify-between items-center gap-2">
          <h1 className="text-base font-black text-white flex items-center gap-2.5 min-w-0">
            <TenantBrandBadge logoPath={brandLogo} companyName={brandName} size="md" />
            <span className="truncate">{brandName}</span>
          </h1>
          <button
            onClick={() => setIsSidebarOpen(false)}
            className="md:hidden text-slate-400 hover:text-white p-1 rounded"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {/* Main Operational Navigation */}
          <div className="space-y-1">
            {operationalItems.map((item) => {
              const badgeCount = getNewCount(item.id);
              const isActive = activeTab === item.id;
              const lockedFeature = lockedFeatureFor(item.id);
              const isPlanLocked = lockedFeature !== null;
              const minPlan = lockedFeature && isFeatureKey(lockedFeature) ? FEATURE_MIN_PLAN[lockedFeature] : undefined;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (lockedFeature) {
                      toast.warning(featureLockedMessageAr(lockedFeature));
                      return;
                    }
                    if (item.id === 'hr') {
                      onRefreshHr();
                    }
                    navigate(item.id);
                    setIsSidebarOpen(false);
                    window.scrollTo(0, 0);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all text-sm font-medium ${
                    isPlanLocked
                      ? 'text-slate-500 hover:bg-slate-800/60 cursor-not-allowed'
                      : isActive
                        ? 'bg-blue-600 text-white shadow-md font-bold'
                        : 'hover:bg-slate-800 hover:text-white text-slate-300'
                  }`}
                  title={lockedFeature ? featureLockedMessageAr(lockedFeature) : undefined}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-5 h-5 flex-shrink-0 ${isActive && !isPlanLocked ? 'text-white' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {isPlanLocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold">
                      <Lock className="w-2.5 h-2.5" />
                      {minPlan ?? 'مقفلة'}
                    </span>
                  ) : (
                    badgeCount > 0 && (
                      <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center justify-center animate-in zoom-in">
                        {badgeCount}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>

          {/* Admin System Management Section */}
          {adminItems.length > 0 && (
            <div className="pt-4">
              <div className="px-3 pb-2 flex items-center gap-2">
                <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">{t('nav.systemAdminSection')}</span>
                <div className="flex-1 h-px bg-slate-800/80" />
              </div>
              <div className="space-y-1">
                {adminItems.map((item) => {
                  const isActive = activeTab === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        navigate(item.id);
                        setIsSidebarOpen(false);
                        window.scrollTo(0, 0);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all text-sm font-medium ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-md font-bold'
                          : 'hover:bg-slate-800 hover:text-white text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                        <span>{item.label}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* User info & logout */}
        <div className="px-4 py-4 border-t border-slate-800">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-black text-sm flex-shrink-0">
              {currentUser.displayName ? currentUser.displayName.charAt(0) : 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-white font-bold text-sm truncate">{currentUser.displayName}</div>
              <div className="text-slate-400 text-xs truncate">
                {currentUser.role === 'super_admin'
                  ? t('role.superAdmin')
                  : currentUser.role === 'admin'
                    ? t('role.admin')
                    : t('role.user')}
              </div>
            </div>
          </div>
          {LANGUAGE_SWITCHER_ENABLED && (
            <div className="flex items-center gap-2 mb-2">
              <button
                type="button"
                onClick={toggleLanguage}
                className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold transition-colors"
                aria-label={t('app.switchLangAria')}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-400" />
                  {t('app.languageLabel')}
                </span>
                <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-blue-300">
                  {language === 'ar' ? 'AR / EN' : 'EN / AR'}
                </span>
              </button>
            </div>
          )}
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-slate-400 hover:bg-red-900/30 hover:text-red-400 transition-colors text-sm font-medium"
          >
            <LogOut className="w-4 h-4" /> {t('nav.logout')}
          </button>
        </div>
      </aside>
    </>
  );
};

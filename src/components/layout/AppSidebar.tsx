import React from 'react';
import { LogOut, X, Lock, Globe } from 'lucide-react';
import { LANGUAGE_SWITCHER_ENABLED, useI18n } from '../../context/I18nContext';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { resolveHeaderBrandName } from '../../context/authSessionHelpers';
import { featureLockedMessageAr } from '../../config/featureMap';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import { TenantBrandBadge } from '../ui/TenantBrandBadge';
import { IconButton } from '../ui/Button';
import type { useAppNav } from './useAppNav';
import { roleLabelKey } from './navItems';

export interface AppSidebarProps {
  isSidebarOpen: boolean;
  setIsSidebarOpen: (val: boolean) => void;
  currentUser: { displayName: string; role?: string };
  logout: () => void;
  getNewCount: (tabId: string) => number;
  nav: ReturnType<typeof useAppNav>;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isSidebarOpen,
  setIsSidebarOpen,
  currentUser,
  logout,
  getNewCount,
  nav,
}) => {
  const { language, isRtl, toggleLanguage, t } = useI18n();
  const { appSettings } = useSettings();
  const { currentUser: authUser, tenantProfile } = useAuth();
  const brandLogo = appSettings?.logoBase64 || null;
  const brandName = resolveHeaderBrandName({
    currentUser: authUser,
    tenantProfile,
    companyNameAr: appSettings?.companyNameAr,
    fallbackTitle: t('app.title'),
  });

  const sidePositionClass = `start-0 ${
    isSidebarOpen ? 'translate-x-0' : isRtl ? 'translate-x-full' : '-translate-x-full'
  }`;

  return (
    <>
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="md:hidden fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40" onClick={() => setIsSidebarOpen(false)} />
      )}

      <aside
        aria-label={t('nav.mainMenu')}
        className={`w-64 max-w-[85vw] bg-surface-card text-ink border-e border-border-subtle flex flex-col z-50 fixed h-full top-0 transform transition-transform duration-300 md:translate-x-0 shadow-overlay md:shadow-none ${sidePositionClass}`}
      >
        {/* Company brand */}
        <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-border-subtle shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <TenantBrandBadge logoPath={brandLogo} companyName={brandName} size="md" />
            <span className="min-w-0 flex flex-col leading-tight">
              <span className="text-sm font-bold text-ink truncate">{brandName}</span>
              <span className="text-[11px] text-ink-muted truncate">{PLATFORM_NAME_AR}</span>
            </span>
          </div>
          <IconButton
            icon={X}
            label={t('ui.closeBtn')}
            size="sm"
            className="md:hidden"
            onClick={() => setIsSidebarOpen(false)}
          />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {nav.groups.map((group) => (
            <div key={group.id} className="space-y-0.5">
              {group.label && (
                <div className="px-3 pb-1.5 text-[11px] font-semibold text-ink-muted">{group.label}</div>
              )}
              {group.items.map((item) => {
                const isActive = nav.activeTab === item.id;
                const lockedFeature = nav.lockedFeatureFor(item.id);
                const minPlan = nav.minPlanFor(lockedFeature);
                const badgeCount = getNewCount(item.id);
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    title={lockedFeature ? featureLockedMessageAr(lockedFeature) : undefined}
                    onClick={() => {
                      if (nav.openTab(item.id)) setIsSidebarOpen(false);
                    }}
                    className={`relative w-full h-10 flex items-center gap-3 px-3 rounded-control text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-primary ${
                      lockedFeature
                        ? 'text-ink-muted hover:bg-surface-muted cursor-not-allowed'
                        : isActive
                          ? 'bg-brand-soft text-brand-ink font-semibold'
                          : 'text-ink hover:bg-surface-muted'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute start-0 top-2 bottom-2 w-1 rounded-full bg-brand-primary" aria-hidden="true" />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${isActive && !lockedFeature ? 'text-brand-primary' : 'text-ink-muted'}`}
                      aria-hidden="true"
                    />
                    <span className="flex-1 text-start truncate">{item.label}</span>
                    {lockedFeature ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft text-warning-ink px-2 py-0.5 text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                        {minPlan ?? 'مقفلة'}
                      </span>
                    ) : (
                      badgeCount > 0 && (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-brand-primary text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {badgeCount}
                        </span>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Signed-in user */}
        <div className="px-3 py-3 border-t border-border-subtle shrink-0 space-y-2">
          {LANGUAGE_SWITCHER_ENABLED && (
            <button
              type="button"
              onClick={toggleLanguage}
              className="w-full h-9 flex items-center justify-between px-3 rounded-control bg-surface-muted text-ink text-xs font-semibold"
              aria-label={t('app.switchLangAria')}
            >
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
                {t('app.languageLabel')}
              </span>
              <span className="font-mono text-[11px] text-ink-muted">{language === 'ar' ? 'AR / EN' : 'EN / AR'}</span>
            </button>
          )}
          <div className="flex items-center gap-3 px-1">
            <span className="w-9 h-9 rounded-full bg-brand-soft text-brand-primary flex items-center justify-center font-bold text-sm shrink-0">
              {currentUser.displayName ? currentUser.displayName.charAt(0) : 'U'}
            </span>
            <span className="flex-1 min-w-0 flex flex-col leading-tight">
              <span className="text-sm font-semibold text-ink truncate">{currentUser.displayName}</span>
              <span className="text-xs text-ink-muted truncate">{t(roleLabelKey(currentUser.role))}</span>
            </span>
            <IconButton icon={LogOut} label={t('nav.logout')} size="sm" onClick={logout} className="hover:!text-danger-ink hover:!bg-danger-soft" />
          </div>
        </div>
      </aside>
    </>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { LogOut, X, Lock, Globe, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { LANGUAGE_SWITCHER_ENABLED, useI18n } from '../../context/I18nContext';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { useToast } from '../../context/ToastContext';
import { resolveHeaderBrandName } from '../../context/authSessionHelpers';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import { TenantBrandBadge } from '../ui/TenantBrandBadge';
import { IconButton } from '../ui/Button';
import type { useAppNav } from './useAppNav';
import { roleLabelKey, type LockedNavItem } from './navItems';
import { CustomizeMenuDialog, UpgradeDialog } from './NavDialogs';

const NAV_BUTTON =
  'relative w-full h-10 flex items-center gap-3 px-3 rounded-control text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-primary';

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

  const { subscription } = useSubscription();
  const toast = useToast();
  const [lockedOpen, setLockedOpen] = useState(false);
  const [upgradeItem, setUpgradeItem] = useState<LockedNavItem | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const lockedListRef = useRef<HTMLDivElement>(null);

  // The group sits at the end of a long menu: bring the opened list into view.
  useEffect(() => {
    if (lockedOpen) lockedListRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [lockedOpen]);

  const saveHidden = async (hidden: string[]) => {
    setCustomizeOpen(false);
    const saved = await nav.saveHidden({ hidden });
    if (!saved) toast.warning('حُفظ التخصيص على هذا الجهاز فقط، وتعذّر حفظه في حسابك. حاول مرة أخرى لاحقاً.');
  };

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

        <nav data-guide="nav" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {nav.groups.map((group) => (
            <div key={group.id} className="space-y-0.5">
              {group.label && (
                <div className="px-3 pb-1.5 text-[11px] font-semibold text-ink-muted">{group.label}</div>
              )}
              {group.items.map((item) => {
                const isActive = nav.activeTab === item.id;
                const badgeCount = getNewCount(item.id);
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => {
                      if (nav.openTab(item.id)) setIsSidebarOpen(false);
                    }}
                    className={`${NAV_BUTTON} ${
                      isActive ? 'bg-brand-soft text-brand-ink font-semibold' : 'text-ink hover:bg-surface-muted'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute start-0 top-2 bottom-2 w-1 rounded-full bg-brand-primary" aria-hidden="true" />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-brand-primary' : 'text-ink-muted'}`}
                      aria-hidden="true"
                    />
                    <span className="flex-1 text-start truncate">{item.label}</span>
                    {badgeCount > 0 && (
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-brand-primary text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {nav.locked.length > 0 && (
            <div className="space-y-0.5 pt-3 border-t border-border-subtle">
              <button
                type="button"
                aria-expanded={lockedOpen}
                aria-controls="sidebar-locked-pages"
                onClick={() => setLockedOpen((open) => !open)}
                className={`${NAV_BUTTON} h-9 text-xs font-semibold text-ink-muted hover:bg-surface-muted`}
              >
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-start">متاح في باقات أعلى</span>
                <span className="tabular-nums">{nav.locked.length}</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform ${lockedOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {lockedOpen && (
                <div id="sidebar-locked-pages" ref={lockedListRef} className="space-y-0.5">
                  {nav.locked.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => setUpgradeItem(item)}
                        className={`${NAV_BUTTON} text-ink-muted hover:bg-surface-muted`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                        <span className="flex-1 text-start truncate">{item.label}</span>
                        <Lock className="w-3.5 h-3.5 shrink-0 text-warning-ink" aria-label="غير مشمول في الباقة" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Signed-in user */}
        <div className="px-3 py-3 border-t border-border-subtle shrink-0 space-y-2">
          <button
            type="button"
            aria-haspopup="dialog"
            data-guide="customize-menu"
            onClick={() => setCustomizeOpen(true)}
            className={`${NAV_BUTTON} h-9 text-xs font-semibold text-ink-muted hover:bg-surface-muted`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 text-start">تخصيص القائمة</span>
            {nav.hidden.length > 0 && <span className="tabular-nums">{nav.hidden.length} مخفي</span>}
          </button>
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
          <div data-guide="sidebar-account" className="flex items-center gap-3 px-1">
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

      <UpgradeDialog
        item={upgradeItem}
        planNameAr={subscription?.planNameAr}
        onClose={() => setUpgradeItem(null)}
        onRequestUpgrade={() => {
          setUpgradeItem(null);
          if (nav.openTab('billing')) setIsSidebarOpen(false);
        }}
      />
      <CustomizeMenuDialog
        isOpen={customizeOpen}
        groups={nav.available}
        hidden={nav.hidden}
        onClose={() => setCustomizeOpen(false)}
        onSave={(hidden) => void saveHidden(hidden)}
      />
    </>
  );
};

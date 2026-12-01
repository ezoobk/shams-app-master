import React from 'react';
import { Database, RefreshCw, X, List, Globe } from 'lucide-react';
import { API_BASE_URL } from '../../api/client';
import { LANGUAGE_SWITCHER_ENABLED, useI18n } from '../../context/I18nContext';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { resolveHeaderBrandName } from '../../context/authSessionHelpers';
import { TenantBrandBadge } from '../ui/TenantBrandBadge';

export interface AppHeaderProps {
  migrationToast: boolean;
  setMigrationToast: (val: boolean) => void;
  syncErrorMessage: string | null;
  setSyncErrorMessage: (val: string | null) => void;
  serverOnline: boolean | null;
  onRetryConnection: () => void;
  onOpenSidebar: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  migrationToast,
  setMigrationToast,
  syncErrorMessage,
  setSyncErrorMessage,
  serverOnline,
  onRetryConnection,
  onOpenSidebar,
}) => {
  const { language, toggleLanguage, t } = useI18n();
  const { appSettings } = useSettings();
  const { currentUser, tenantProfile } = useAuth();
  const brandLogo = appSettings?.logoBase64 || null;
  const brandName = resolveHeaderBrandName({
    currentUser,
    tenantProfile,
    companyNameAr: appSettings?.companyNameAr,
    fallbackTitle: t('app.title'),
  });
  return (
    <>
      {/* Migration Success Toast */}
      {migrationToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-6 py-3 rounded-lg shadow-2xl z-50 flex items-center gap-3 w-11/12 md:w-auto">
          <Database className="w-5 h-5 flex-shrink-0" />
          <div className="font-bold text-sm md:text-base">تم ترحيل البيانات بنجاح إلى قاعدة بيانات SQLite!</div>
          <button
            onClick={() => setMigrationToast(false)}
            className="ms-auto hover:bg-emerald-700 p-1 rounded-full"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sync Failure Toast */}
      {syncErrorMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-amber-600 text-white px-6 py-3 rounded-lg shadow-2xl z-[110] flex items-center gap-3 w-11/12 md:w-auto border border-amber-400">
          <RefreshCw className="w-5 h-5 flex-shrink-0 animate-spin" />
          <div className="font-bold text-sm md:text-base">{syncErrorMessage}</div>
          <button
            onClick={() => setSyncErrorMessage(null)}
            className="ms-auto hover:bg-amber-700 p-1 rounded-full"
            title="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Server Offline Banner */}
      {serverOnline === false && (
        <div className="fixed top-0 left-0 right-0 bg-red-600 text-white text-center py-2.5 px-4 text-xs md:text-sm font-bold z-[100] flex flex-wrap items-center justify-center gap-3 shadow-lg">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>
            انقطع الاتصال بالخادم الرئيسي ({API_BASE_URL})! لحماية الأرقام والبيانات، تم إيقاف إصدار أرقام جديدة مؤقتاً لحين عودة الاتصال.
          </span>
          <button
            onClick={onRetryConnection}
            className="bg-white text-red-700 px-3 py-1 rounded text-xs font-bold hover:bg-red-50 transition-colors shadow-sm"
          >
            {t('header.retryNow')}
          </button>
        </div>
      )}

      {/* Mobile Top Bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-slate-900 text-white z-30 flex items-center justify-between gap-2 px-3 shadow-lg">
        <h1 className="flex-1 min-w-0 text-sm sm:text-base font-black flex items-center gap-2">
          <TenantBrandBadge logoPath={brandLogo} companyName={brandName} size="sm" />
          <span className="truncate">{brandName}</span>
        </h1>
        <div className="flex items-center gap-1.5 shrink-0">
          {LANGUAGE_SWITCHER_ENABLED && (
            <button
              type="button"
              onClick={toggleLanguage}
              className="px-2.5 min-h-[38px] bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 whitespace-nowrap"
              aria-label={t('app.switchLangAria')}
            >
              <Globe className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>{language === 'ar' ? 'EN' : 'AR'}</span>
            </button>
          )}
          <button
            onClick={onOpenSidebar}
            className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center bg-slate-800 hover:bg-slate-700 rounded-lg text-white shrink-0"
            title={t('header.openMenu')}
            aria-label={t('header.openMenu')}
          >
            <List className="w-5 h-5" />
          </button>
        </div>
      </div>
    </>
  );
};

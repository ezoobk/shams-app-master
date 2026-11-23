import React from 'react';
import { Database, RefreshCw, X, LayoutDashboard, List } from 'lucide-react';
import { API_BASE_URL } from '../../api/client';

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
  return (
    <>
      {/* Migration Success Toast */}
      {migrationToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-6 py-3 rounded-lg shadow-2xl z-50 flex items-center gap-3 w-11/12 md:w-auto">
          <Database className="w-5 h-5 flex-shrink-0" />
          <div className="font-bold text-sm md:text-base">تم ترحيل البيانات بنجاح إلى قاعدة بيانات SQLite!</div>
          <button
            onClick={() => setMigrationToast(false)}
            className="mr-auto hover:bg-emerald-700 p-1 rounded-full"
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
            className="mr-auto hover:bg-amber-700 p-1 rounded-full"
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
            إعادة المحاولة الآن
          </button>
        </div>
      )}

      {/* Server Online Badge */}
      {serverOnline === true && (
        <div className="fixed bottom-4 left-4 bg-emerald-700/90 text-white text-xs px-3 py-1.5 rounded-full z-40 flex items-center gap-1.5 shadow-lg backdrop-blur">
          <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse inline-block" />
          متصل بالخادم الرئيسي
        </div>
      )}

      {/* Mobile Top Bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-slate-900 text-white z-30 flex items-center justify-between px-4 shadow-lg">
        <h1 className="text-lg font-black flex items-center gap-2">
          <LayoutDashboard className="w-5 h-5 text-blue-500" /> شمس للأعمال المعدنية
        </h1>
        <button
          onClick={onOpenSidebar}
          className="p-2 bg-slate-800 rounded-lg text-white"
          title="فتح القائمة الجانبية"
        >
          <List className="w-6 h-6" />
        </button>
      </div>
    </>
  );
};

import React from 'react';
import { CheckCircle2, LayoutGrid, Plus, RefreshCw, Table2, Users } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';

interface EmployeesHeaderProps {
  canSync: boolean;
  canCreate: boolean;
  isSyncing: boolean;
  onMatchActive: () => void;
  onSyncEmployees: () => void;
  onCreateNew: () => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Header banner with ZKTeco sync controls, create button, and Table/Cards view switcher. */
export const EmployeesHeader: React.FC<EmployeesHeaderProps> = ({
  canSync,
  canCreate,
  isSyncing,
  onMatchActive,
  onSyncEmployees,
  onCreateNew,
  viewMode,
  onViewModeChange,
}) => (
  <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
    <div className="min-w-0">
      <h2 className="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2.5">
        <Users className="w-6 h-6 text-blue-600 shrink-0" />
        <span>دليل وسجلات الموظفين</span>
      </h2>
      <p className="text-xs text-slate-500 mt-1">
        إدارة بيانات الموظفين، ربط الورديات، وتحديد أنظمة الرواتب وسعر ساعات العمل الإضافي
      </p>
    </div>

    <div className="flex items-center flex-wrap gap-2 w-full lg:w-auto">
      {canSync && (
        <button
          type="button"
          onClick={onMatchActive}
          disabled={isSyncing}
          className="inline-flex min-h-[38px] items-center justify-center gap-2 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs rounded-xl transition-all disabled:opacity-50 shadow-2xs flex-1 sm:flex-initial cursor-pointer"
          title="مطابقة الموظفين مع جهاز البصمة وحذف الموظفين القدامى غير المسجلين"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>مطابقة مع الجهاز (الموظفين النشطين)</span>
        </button>
      )}

      {canSync && (
        <button
          type="button"
          onClick={onSyncEmployees}
          disabled={isSyncing}
          className="inline-flex min-h-[38px] items-center justify-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all disabled:opacity-50 flex-1 sm:flex-initial cursor-pointer"
          title="سحب وتحديث بيانات الموظفين المسجلين في جهاز البصمة"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-blue-600 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{isSyncing ? 'جاري السحب...' : 'سحب الموظفين من الجهاز'}</span>
        </button>
      )}

      {canCreate && (
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex min-h-[38px] items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex-1 sm:flex-initial cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>إضافة موظف جديد</span>
        </button>
      )}

      {/* View mode toggle */}
      <div
        className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 shrink-0 print:hidden"
        role="group"
        aria-label="وضع عرض الموظفين"
      >
        <button
          type="button"
          onClick={() => onViewModeChange('table')}
          aria-pressed={viewMode === 'table'}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
            viewMode === 'table'
              ? 'bg-white text-blue-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          <span>جدول</span>
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange('cards')}
          aria-pressed={viewMode === 'cards'}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
            viewMode === 'cards'
              ? 'bg-white text-blue-600 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>بطاقات</span>
        </button>
      </div>
    </div>
  </div>
);

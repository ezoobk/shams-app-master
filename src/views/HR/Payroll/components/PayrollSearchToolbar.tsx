import React from 'react';
import { LayoutGrid, Search, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';

interface PayrollSearchToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Shared search bar and Table/Cards view switcher for the Payroll view. */
export const PayrollSearchToolbar: React.FC<PayrollSearchToolbarProps> = ({
  searchQuery,
  onSearchChange,
  viewMode,
  onViewModeChange,
}) => (
  <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        placeholder="بحث في كشف المسير باسم الموظف، القسم، أو كود البصمة..."
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        className="w-full min-h-[38px] ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition-colors"
      />
    </div>

    <div
      className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 self-end sm:self-auto shrink-0 print:hidden"
      role="group"
      aria-label="وضع عرض مسير الرواتب"
    >
      <button
        type="button"
        onClick={() => onViewModeChange('table')}
        aria-pressed={viewMode === 'table'}
        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
          viewMode === 'table'
            ? 'bg-white text-blue-700 shadow-xs'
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
            ? 'bg-white text-blue-700 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        <span>بطاقات</span>
      </button>
    </div>
  </div>
);

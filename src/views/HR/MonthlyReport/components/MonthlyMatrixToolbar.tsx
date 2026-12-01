import React from 'react';
import { Download, Search } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import { MonthlyReportViewModeToggle } from './MonthlyReportViewModeToggle';

interface MonthlyMatrixToolbarProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onExportExcel: () => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Search, Excel export, and Table/Cards view switcher bar for MonthlyMatrix subview. */
export const MonthlyMatrixToolbar: React.FC<MonthlyMatrixToolbarProps> = ({
  searchQuery,
  setSearchQuery,
  onExportExcel,
  viewMode,
  onViewModeChange,
}) => (
  <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        placeholder="بحث باسم الموظف أو القسم..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        className="w-full min-h-[38px] ps-9 pe-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition-colors"
      />
    </div>
    <div className="flex items-center justify-end gap-2 flex-wrap">
      <button
        type="button"
        onClick={onExportExcel}
        className="min-h-[38px] flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4 text-emerald-600" />
        <span>تصدير Excel</span>
      </button>
      <MonthlyReportViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
    </div>
  </div>
);

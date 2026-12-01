import React from 'react';
import { LayoutGrid, Search, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { HREmployee } from '../../../../types';

interface TransactionsFilterBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  filterType: string;
  onFilterTypeChange: (val: string) => void;
  filterEmployeeId: string;
  onFilterEmployeeChange: (val: string) => void;
  employees: HREmployee[];
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Search, type/employee filter bar, and persistent Table/Cards toggle for HR transactions. */
export const TransactionsFilterBar: React.FC<TransactionsFilterBarProps> = ({
  searchQuery,
  onSearchChange,
  filterType,
  onFilterTypeChange,
  filterEmployeeId,
  onFilterEmployeeChange,
  employees,
  viewMode,
  onViewModeChange,
}) => (
  <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        placeholder="بحث باسم الموظف أو سبب الحركة..."
        value={searchQuery}
        onChange={e => onSearchChange(e.target.value)}
        className="w-full min-h-[38px] ps-9 pe-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition-colors"
      />
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:flex lg:items-center">
      <select
        value={filterType}
        onChange={e => onFilterTypeChange(e.target.value)}
        className="w-full lg:w-52 min-h-[38px] p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium text-slate-700 outline-none focus:bg-white"
      >
        <option value="all">كل أنواع الحركات</option>
        <option value="advance">سلفيات فقط</option>
        <option value="deduction">خصومات فقط</option>
        <option value="bonus">مكافآت فقط</option>
        <option value="allowance">بدلات فقط</option>
      </select>

      <select
        value={filterEmployeeId}
        onChange={e => onFilterEmployeeChange(e.target.value)}
        className="w-full lg:w-60 min-h-[38px] p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium text-slate-700 outline-none focus:bg-white"
      >
        <option value="all">كل الموظفين</option>
        {employees.map(e => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
    </div>

    <div
      className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 self-end lg:self-auto shrink-0 print:hidden"
      role="group"
      aria-label="وضع عرض الحركات"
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

import React from 'react';
import { LayoutGrid, Search, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { AttendanceStats } from '../types';

interface AttendanceFilterBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedDept: string;
  onDeptChange: (val: string) => void;
  departments: string[];
  statusFilter: string;
  onStatusChange: (val: string) => void;
  totalAnalysisCount: number;
  stats: AttendanceStats;
  selectedZkFilter: string;
  onZkFilterChange: (val: string) => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Search, department/status/biometric filters, and persistent responsive Table/Cards toggle. */
export const AttendanceFilterBar: React.FC<AttendanceFilterBarProps> = ({
  searchQuery,
  onSearchChange,
  selectedDept,
  onDeptChange,
  departments,
  statusFilter,
  onStatusChange,
  totalAnalysisCount,
  stats,
  selectedZkFilter,
  onZkFilterChange,
  viewMode,
  onViewModeChange,
}) => (
  <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
    {/* Search */}
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        placeholder="بحث بالاسم أو رقم البصمة..."
        value={searchQuery}
        onChange={e => onSearchChange(e.target.value)}
        className="w-full min-h-[38px] ps-9 pe-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition-colors"
      />
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:flex lg:items-center">
      {/* Department Filter */}
      <select
        value={selectedDept}
        onChange={e => onDeptChange(e.target.value)}
        className="w-full lg:w-48 min-h-[38px] p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium text-slate-700 outline-none focus:bg-white"
      >
        <option value="all">كل الأقسام ({departments.length})</option>
        {departments.map(d => (
          <option key={d} value={d}>{d}</option>
        ))}
      </select>

      {/* Status Filter */}
      <select
        value={statusFilter}
        onChange={e => onStatusChange(e.target.value)}
        className="w-full lg:w-48 min-h-[38px] p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium text-slate-700 outline-none focus:bg-white"
      >
        <option value="all">كل الحالات ({totalAnalysisCount})</option>
        <option value="present">الحاضرون فقط ({stats.present})</option>
        <option value="late">المتأخرون فقط ({stats.late})</option>
        <option value="absent">الغائبون فقط ({stats.absent})</option>
        <option value="single_punch">بصمة مفردة ({stats.singlePunch})</option>
        <option value="leave">في إجازة ({stats.leave})</option>
      </select>

      {/* Attendance Mode / ZK Filter */}
      <select
        value={selectedZkFilter}
        onChange={e => onZkFilterChange(e.target.value)}
        className="w-full lg:w-48 min-h-[38px] p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium text-slate-700 outline-none focus:bg-white"
      >
        <option value="all">كل طرق التحضير</option>
        <option value="zk">مربوط بجهاز البصمة فقط</option>
        <option value="manual">غير مربوط (دوام معتمد / يدوي)</option>
      </select>
    </div>

    {/* View Switcher (Table / Cards) */}
    <div
      className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 self-end lg:self-auto shrink-0 print:hidden"
      role="group"
      aria-label="وضع عرض الحضور"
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

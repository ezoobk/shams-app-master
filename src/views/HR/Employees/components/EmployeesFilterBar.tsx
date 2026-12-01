import React from 'react';
import { Search } from 'lucide-react';
import type { EmployeesStats, ZkLinkFilter } from '../types';

interface EmployeesFilterBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  selectedZkLink: ZkLinkFilter;
  onZkLinkChange: (val: ZkLinkFilter) => void;
  stats: EmployeesStats;
  selectedDept: string;
  onDeptChange: (val: string) => void;
  departments: string[];
  selectedSalaryType: string;
  onSalaryTypeChange: (val: string) => void;
}

/** Search and multi-criteria filter bar adapted cleanly for 360px-430px mobile viewports. */
export const EmployeesFilterBar: React.FC<EmployeesFilterBarProps> = ({
  searchQuery,
  onSearchChange,
  selectedZkLink,
  onZkLinkChange,
  stats,
  selectedDept,
  onDeptChange,
  departments,
  selectedSalaryType,
  onSalaryTypeChange,
}) => (
  <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        placeholder="بحث باسم الموظف، المسمى الوظيفي، أو كود البصمة..."
        value={searchQuery}
        onChange={e => onSearchChange(e.target.value)}
        className="w-full min-h-[38px] ps-9 pe-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition-colors"
      />
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:flex lg:items-center">
      <select
        value={selectedZkLink}
        onChange={e => onZkLinkChange(e.target.value as ZkLinkFilter)}
        className="w-full lg:w-52 min-h-[38px] p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium text-slate-700 outline-none focus:bg-white"
      >
        <option value="all">كل الموظفين (بصمة + يدوي)</option>
        <option value="zk">مربوطين بجهاز البصمة ({stats.zkCount})</option>
        <option value="manual">غير مربوطين بالبصمة ({stats.manualCount})</option>
      </select>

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

      <select
        value={selectedSalaryType}
        onChange={e => onSalaryTypeChange(e.target.value)}
        className="w-full lg:w-48 min-h-[38px] p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium text-slate-700 outline-none focus:bg-white"
      >
        <option value="all">كل أنظمة الأجور</option>
        <option value="monthly">راتب شهري ثابت</option>
        <option value="daily">يومية عمل</option>
      </select>
    </div>
  </div>
);

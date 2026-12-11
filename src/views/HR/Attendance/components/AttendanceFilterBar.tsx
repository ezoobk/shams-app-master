import React from 'react';
import { LayoutGrid, Search, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { AttendanceStats } from '../types';
import { Card } from '../../../../components/ui/Card';
import { Input, Select } from '../../../../components/ui/Field';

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

/** Search, department/status/attendance-mode filters, and the table/cards toggle. */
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
  <Card className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
      <Input
        type="search"
        placeholder="بحث بالاسم أو رقم البصمة…"
        aria-label="بحث بالاسم أو رقم البصمة"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        className="ps-9"
      />
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 lg:flex lg:items-center">
      <Select value={selectedDept} onChange={(e) => onDeptChange(e.target.value)} aria-label="القسم" className="w-full lg:w-44">
        <option value="all">كل الأقسام ({departments.length})</option>
        {departments.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </Select>
      <Select value={statusFilter} onChange={(e) => onStatusChange(e.target.value)} aria-label="الحالة" className="w-full lg:w-44">
        <option value="all">كل الحالات ({totalAnalysisCount})</option>
        <option value="present">الحاضرون فقط ({stats.present})</option>
        <option value="late">المتأخرون فقط ({stats.late})</option>
        <option value="absent">الغائبون فقط ({stats.absent})</option>
        <option value="single_punch">بصمة مفردة ({stats.singlePunch})</option>
        <option value="leave">في إجازة ({stats.leave})</option>
      </Select>
      <Select value={selectedZkFilter} onChange={(e) => onZkFilterChange(e.target.value)} aria-label="طريقة التحضير" className="w-full lg:w-48">
        <option value="all">كل طرق التحضير</option>
        <option value="zk">مربوط بجهاز البصمة فقط</option>
        <option value="manual">غير مربوط (دوام معتمد / يدوي)</option>
      </Select>
    </div>

    <div role="group" aria-label="طريقة العرض" className="flex p-0.5 rounded-control bg-surface-muted self-end lg:self-auto shrink-0 print:hidden">
      {([
        { mode: 'table', icon: Table2, label: 'عرض كجدول' },
        { mode: 'cards', icon: LayoutGrid, label: 'عرض كبطاقات' },
      ] as const).map(({ mode, icon: Icon, label }) => (
        <button
          key={mode}
          type="button"
          onClick={() => onViewModeChange(mode)}
          aria-pressed={viewMode === mode}
          aria-label={label}
          title={label}
          className={`h-9 w-9 flex items-center justify-center rounded-control transition-colors ${
            viewMode === mode ? 'bg-surface-card shadow-card text-brand-primary' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Icon className="w-4 h-4" aria-hidden="true" />
        </button>
      ))}
    </div>
  </Card>
);

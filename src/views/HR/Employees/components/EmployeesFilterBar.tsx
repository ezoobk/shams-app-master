import React from 'react';
import { Search } from 'lucide-react';
import type { EmployeesStats, ZkLinkFilter } from '../types';
import { Card } from '../../../../components/ui/Card';
import { Input, Select } from '../../../../components/ui/Field';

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

/** Search and multi-criteria filter bar. */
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
  <Card className="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center">
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
      <Input
        type="search"
        placeholder="بحث باسم الموظف، المسمى الوظيفي، أو كود البصمة..."
        aria-label="بحث في الموظفين"
        value={searchQuery}
        onChange={e => onSearchChange(e.target.value)}
        className="ps-9"
      />
    </div>

    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:items-center">
      <Select
        aria-label="الربط بجهاز البصمة"
        value={selectedZkLink}
        onChange={e => onZkLinkChange(e.target.value as ZkLinkFilter)}
        className="lg:w-56"
      >
        <option value="all">كل الموظفين (بصمة + يدوي)</option>
        <option value="zk">مربوطين بجهاز البصمة ({stats.zkCount})</option>
        <option value="manual">غير مربوطين بالبصمة ({stats.manualCount})</option>
      </Select>
      <Select aria-label="القسم" value={selectedDept} onChange={e => onDeptChange(e.target.value)} className="lg:w-44">
        <option value="all">كل الأقسام ({departments.length})</option>
        {departments.map(d => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </Select>
      <Select
        aria-label="نظام الأجر"
        value={selectedSalaryType}
        onChange={e => onSalaryTypeChange(e.target.value)}
        className="lg:w-44"
      >
        <option value="all">كل أنظمة الأجور</option>
        <option value="monthly">راتب شهري ثابت</option>
        <option value="daily">يومية عمل</option>
      </Select>
    </div>
  </Card>
);

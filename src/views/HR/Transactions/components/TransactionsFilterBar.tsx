import React from 'react';
import { LayoutGrid, Search, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { HREmployee } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { Input, Select } from '../../../../components/ui/Field';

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

const VIEW_MODES = [
  { id: 'table', label: 'عرض كجدول', icon: Table2 },
  { id: 'cards', label: 'عرض كبطاقات', icon: LayoutGrid },
] as const;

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
  <Card className="flex flex-col items-stretch gap-3 lg:flex-row lg:items-center">
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
      <Input
        type="search"
        placeholder="بحث باسم الموظف أو سبب الحركة..."
        aria-label="بحث في الحركات"
        value={searchQuery}
        onChange={e => onSearchChange(e.target.value)}
        className="ps-9"
      />
    </div>

    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:items-center">
      <Select aria-label="نوع الحركة" value={filterType} onChange={e => onFilterTypeChange(e.target.value)} className="lg:w-48">
        <option value="all">كل أنواع الحركات</option>
        <option value="advance">سلفيات فقط</option>
        <option value="deduction">خصومات فقط</option>
        <option value="bonus">مكافآت فقط</option>
        <option value="allowance">بدلات فقط</option>
      </Select>
      <Select
        aria-label="الموظف"
        value={filterEmployeeId}
        onChange={e => onFilterEmployeeChange(e.target.value)}
        className="lg:w-56"
      >
        <option value="all">كل الموظفين</option>
        {employees.map(e => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </Select>
    </div>

    <div
      role="group"
      aria-label="وضع عرض الحركات"
      className="flex shrink-0 items-center gap-0.5 self-end rounded-control bg-surface-muted p-0.5 print:hidden lg:self-auto"
    >
      {VIEW_MODES.map(m => {
        const Icon = m.icon;
        const active = viewMode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={active}
            aria-label={m.label}
            title={m.label}
            onClick={() => onViewModeChange(m.id)}
            className={`flex h-9 w-9 items-center justify-center rounded-control transition-colors ${
              active ? 'bg-surface-card text-brand-primary shadow-card' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </button>
        );
      })}
    </div>
  </Card>
);

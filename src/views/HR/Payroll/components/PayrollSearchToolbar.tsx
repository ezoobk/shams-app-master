import React from 'react';
import { LayoutGrid, Search, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import { Card } from '../../../../components/ui/Card';
import { Input } from '../../../../components/ui/Field';

interface PayrollSearchToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

const VIEW_OPTIONS: { mode: ResponsiveViewMode; label: string; icon: typeof Table2 }[] = [
  { mode: 'table', label: 'عرض جدول', icon: Table2 },
  { mode: 'cards', label: 'عرض بطاقات', icon: LayoutGrid },
];

/** Shared search bar and Table/Cards view switcher for the Payroll view. */
export const PayrollSearchToolbar: React.FC<PayrollSearchToolbarProps> = ({
  searchQuery,
  onSearchChange,
  viewMode,
  onViewModeChange,
}) => (
  <Card className="flex items-center gap-3 !p-3">
    <div className="relative min-w-0 flex-1">
      <Search
        className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
        aria-hidden
      />
      <Input
        type="search"
        aria-label="بحث في كشف المسير"
        placeholder="بحث باسم الموظف، القسم، أو كود البصمة..."
        value={searchQuery}
        onChange={e => onSearchChange(e.target.value)}
        className="ps-9"
      />
    </div>

    <div
      className="flex shrink-0 items-center gap-0.5 rounded-control bg-surface-muted p-0.5 print:hidden"
      role="group"
      aria-label="وضع عرض مسير الرواتب"
    >
      {VIEW_OPTIONS.map(({ mode, label, icon: Icon }) => (
        <button
          key={mode}
          type="button"
          onClick={() => onViewModeChange(mode)}
          aria-pressed={viewMode === mode}
          aria-label={label}
          title={label}
          className={`flex h-9 w-9 items-center justify-center rounded-control transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
            viewMode === mode ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </button>
      ))}
    </div>
  </Card>
);

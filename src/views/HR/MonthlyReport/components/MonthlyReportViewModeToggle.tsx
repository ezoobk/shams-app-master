import React from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';

interface MonthlyReportViewModeToggleProps {
  viewMode: ResponsiveViewMode;
  onChange: (mode: ResponsiveViewMode) => void;
}

const OPTIONS: { mode: ResponsiveViewMode; label: string; icon: typeof Table2 }[] = [
  { mode: 'table', label: 'عرض جدول', icon: Table2 },
  { mode: 'cards', label: 'عرض بطاقات', icon: LayoutGrid },
];

/** Shared Table / Cards toggle for MonthlyReport subviews. */
export const MonthlyReportViewModeToggle: React.FC<MonthlyReportViewModeToggleProps> = ({ viewMode, onChange }) => (
  <div
    className="flex shrink-0 items-center gap-0.5 rounded-control bg-surface-muted p-0.5 print:hidden"
    role="group"
    aria-label="وضع عرض التقرير الشهري"
  >
    {OPTIONS.map(({ mode, label, icon: Icon }) => (
      <button
        key={mode}
        type="button"
        onClick={() => onChange(mode)}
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
);

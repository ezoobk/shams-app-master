import React from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';

interface BillingViewModeToggleProps {
  viewMode: ResponsiveViewMode;
  onChange: (mode: ResponsiveViewMode) => void;
}

const VIEW_OPTIONS = [
  { mode: 'table' as const, label: 'جدول', icon: Table2 },
  { mode: 'cards' as const, label: 'بطاقات', icon: LayoutGrid },
];

/** Shared Table / Cards toggle for the subscription billing lists. */
export const BillingViewModeToggle: React.FC<BillingViewModeToggleProps> = ({ viewMode, onChange }) => (
  <div
    className="inline-flex items-center rounded-control bg-surface-muted p-0.5 shrink-0 print:hidden"
    role="group"
    aria-label="وضع عرض سجلات الفوترة"
  >
    {VIEW_OPTIONS.map(({ mode, label, icon: Icon }) => {
      const active = viewMode === mode;
      return (
        <button
          key={mode}
          type="button"
          onClick={() => onChange(mode)}
          aria-pressed={active}
          aria-label={label}
          title={label}
          className={`h-9 w-9 inline-flex items-center justify-center rounded-control transition-colors cursor-pointer ${
            active ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
          }`}
        >
          <Icon className="w-4 h-4" aria-hidden="true" />
        </button>
      );
    })}
  </div>
);

import React from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';

interface SuperAdminViewModeToggleProps {
  viewMode: ResponsiveViewMode;
  onChange: (mode: ResponsiveViewMode) => void;
}

/** Shared touch-friendly Table / Cards toggle across all SuperAdmin dashboard tabs. */
export const SuperAdminViewModeToggle: React.FC<SuperAdminViewModeToggleProps> = ({ viewMode, onChange }) => (
  <div
    className="inline-flex items-center rounded-control bg-surface-muted p-0.5 shrink-0 print:hidden"
    role="group"
    aria-label="وضع عرض الإدارة العليا"
  >
    <button
      type="button"
      onClick={() => onChange('table')}
      aria-pressed={viewMode === 'table'}
      className={`inline-flex h-9 items-center gap-1.5 rounded-control px-3 text-xs font-bold transition-colors cursor-pointer ${
        viewMode === 'table' ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
      }`}
    >
      <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
      <span>جدول</span>
    </button>
    <button
      type="button"
      onClick={() => onChange('cards')}
      aria-pressed={viewMode === 'cards'}
      className={`inline-flex h-9 items-center gap-1.5 rounded-control px-3 text-xs font-bold transition-colors cursor-pointer ${
        viewMode === 'cards' ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
      }`}
    >
      <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
      <span>بطاقات</span>
    </button>
  </div>
);

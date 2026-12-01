import React from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';

interface ReportsViewModeToggleProps {
  viewMode: ResponsiveViewMode;
  onChange: (mode: ResponsiveViewMode) => void;
}

/** Unified touch-friendly Table / Cards toggle for Reports tables. */
export const ReportsViewModeToggle: React.FC<ReportsViewModeToggleProps> = ({
  viewMode,
  onChange,
}) => (
  <div
    className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 print:hidden"
    role="group"
    aria-label="وضع عرض الجداول"
  >
    <button
      type="button"
      onClick={() => onChange('table')}
      aria-pressed={viewMode === 'table'}
      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
        viewMode === 'table'
          ? 'bg-white text-blue-700 shadow-xs'
          : 'text-slate-600 hover:text-slate-900'
      }`}
    >
      <Table2 className="h-3.5 w-3.5" />
      <span>جدول</span>
    </button>
    <button
      type="button"
      onClick={() => onChange('cards')}
      aria-pressed={viewMode === 'cards'}
      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
        viewMode === 'cards'
          ? 'bg-white text-blue-700 shadow-xs'
          : 'text-slate-600 hover:text-slate-900'
      }`}
    >
      <LayoutGrid className="h-3.5 w-3.5" />
      <span>بطاقات</span>
    </button>
  </div>
);

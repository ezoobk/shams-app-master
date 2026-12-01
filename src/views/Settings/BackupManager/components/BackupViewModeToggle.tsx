import React from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../types';

interface BackupViewModeToggleProps {
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

export const BackupViewModeToggle: React.FC<BackupViewModeToggleProps> = ({
  viewMode,
  onViewModeChange,
}) => {
  return (
    <div
      className="inline-flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 gap-1"
      role="group"
      aria-label="طريقة عرض سجل النسخ الاحتياطي"
    >
      <button
        type="button"
        onClick={() => onViewModeChange('cards')}
        aria-pressed={viewMode === 'cards'}
        className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
          viewMode === 'cards'
            ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <LayoutGrid className="w-4 h-4 shrink-0" />
        <span>بطاقات</span>
      </button>
      <button
        type="button"
        onClick={() => onViewModeChange('table')}
        aria-pressed={viewMode === 'table'}
        className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
          viewMode === 'table'
            ? 'bg-white text-blue-700 shadow-xs border border-slate-200'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Table2 className="w-4 h-4 shrink-0" />
        <span>جدول</span>
      </button>
    </div>
  );
};

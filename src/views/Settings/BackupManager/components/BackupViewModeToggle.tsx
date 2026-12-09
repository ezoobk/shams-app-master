import React from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import type { ResponsiveViewMode } from '../types';

const VIEW_OPTIONS = [
  { mode: 'table' as const, label: 'جدول', icon: Table2 },
  { mode: 'cards' as const, label: 'بطاقات', icon: LayoutGrid },
];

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
      className="inline-flex items-center rounded-control bg-surface-muted p-0.5 shrink-0"
      role="group"
      aria-label="طريقة عرض سجل النسخ الاحتياطي"
    >
      {VIEW_OPTIONS.map(({ mode, label, icon: Icon }) => {
        const active = viewMode === mode;
        return (
          <button
            key={mode}
            type="button"
            onClick={() => onViewModeChange(mode)}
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
};
